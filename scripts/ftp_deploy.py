#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Деплой dist/ на Masterhost по FTP (CI). Параметры из env:
FTP_HOST, FTP_USER, FTP_PASS, REMOTE_DIR (например /www/33navesa.ru).

Оптимизации:
- параллельная заливка (DEPLOY_THREADS потоков, по умолчанию 10);
- локальный манифест размеров (MANIFEST_FILE) вместо полного скана сервера
  на каждом прогоне; первый запуск без манифеста сканирует сервер один раз
  и сохраняет результат;
- HTML-файлы всегда заливаются заново (сравнение по размеру пропускает файл,
  если новый и старый случайно совпали по размеру);
- FORCE_UPLOAD: список относительных путей (от dist, через запятую), которые
  заливаются ВСЕГДА.
"""
import os
import sys
import time
import json
import threading
import queue
from ftplib import FTP

HOST = os.environ.get("FTP_HOST", "")
USER = os.environ.get("FTP_USER", "")
PWD = os.environ.get("FTP_PASS", "")
LOCAL = os.path.abspath("dist")
REMOTE = os.environ.get("REMOTE_DIR", "/www/33navesa.ru")
MANIFEST = os.environ.get(
    "MANIFEST_FILE",
    os.path.join(os.path.dirname(os.path.abspath(__file__)), ".deploy-manifest.json"),
)
THREADS = int(os.environ.get("DEPLOY_THREADS", "10"))

if not (HOST and USER and PWD):
    print("Нет FTP_HOST/FTP_USER/FTP_PASS в окружении")
    sys.exit(1)
if not os.path.isdir(LOCAL):
    print("НЕТ ЛОКАЛЬНОЙ ПАПКИ:", LOCAL)
    sys.exit(1)


def connect_with_retry(attempts=5, delay=12):
    """Подключение к FTP с повторами. 530/421/таймауты — временные сбои,
    лечатся повторной попыткой. Возвращает FTP или None."""
    last = None
    for i in range(1, attempts + 1):
        ftp = FTP()
        try:
            ftp.connect(HOST, 21, timeout=40)
            ftp.login(USER, PWD)
            ftp.set_pasv(True)
            return ftp
        except Exception as exc:
            last = exc
            try:
                ftp.close()
            except Exception:
                pass
            print("Подключение к FTP: попытка %d/%d не удалась: %s" % (i, attempts, exc))
            if i < attempts:
                time.sleep(delay * i)
    print("Не удалось подключиться к FTP после %d попыток: %s" % (attempts, last))
    return None


def remote_index(ftp):
    """{путь: размер} всех файлов под REMOTE (полный скан сервера)."""
    idx = {}

    def walk(path):
        try:
            lines = []
            ftp.retrlines("LIST " + path, lines.append)
        except Exception:
            return
        for line in lines:
            parts = line.split(None, 8)
            if len(parts) < 9:
                continue
            perm, size, name = parts[0], parts[4], parts[8]
            if name in (".", ".."):
                continue
            full = path.rstrip("/") + "/" + name
            if perm.startswith("d"):
                walk(full)
            else:
                idx[full] = size

    walk(REMOTE)
    return idx


def load_manifest():
    try:
        with open(MANIFEST, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def save_manifest(idx):
    try:
        with open(MANIFEST, "w", encoding="utf-8") as f:
            json.dump(idx, f, ensure_ascii=False)
    except Exception as exc:
        print("Не удалось сохранить манифест:", exc)


def upload_task(ftp, task):
    """Один файл: создать папку (если надо) и STOR."""
    remote_dir, local_path, remote_path = task
    try:
        ftp.mkd(remote_dir)
    except Exception:
        pass
    try:
        with open(local_path, "rb") as fh:
            ftp.storbinary("STOR " + remote_path, fh, blocksize=65536)
        return ("ok", remote_path)
    except Exception as exc:
        return ("err", remote_path, str(exc))


def worker(q, errors, counters):
    ftp = connect_with_retry()
    if ftp is None:
        # соединение не удалось — все задачи этого потока считаем ошибками
        while True:
            try:
                task = q.get_nowait()
            except queue.Empty:
                break
            errors.append(("err", task[2], "не удалось подключиться к FTP"))
            counters["failures"] += 1
            q.task_done()
        return
    while True:
        try:
            task = q.get_nowait()
        except queue.Empty:
            break
        result = upload_task(ftp, task)
        if result[0] == "ok":
            counters["uploaded"] += 1
        else:
            counters["failures"] += 1
            errors.append(result[1:])
        q.task_done()
    try:
        ftp.quit()
    except Exception:
        pass


def build_tasks(manifest, force):
    """Список задач (remote_dir, local_path, remote_path) на заливку."""
    tasks = []
    skipped = 0
    for root, dirs, files in os.walk(LOCAL):
        rel = os.path.relpath(root, LOCAL)
        remote_dir = REMOTE if rel == "." else REMOTE + "/" + rel.replace(os.sep, "/")
        for f in files:
            local_path = os.path.join(root, f)
            remote_path = remote_dir + "/" + f
            try:
                lsize = os.path.getsize(local_path)
            except Exception:
                continue
            rel_local = f if rel == "." else rel.replace(os.sep, "/") + "/" + f
            always = rel_local.endswith(".html") or rel_local in force
            if remote_path in manifest and manifest[remote_path] == lsize and not always:
                skipped += 1
                continue
            tasks.append((remote_dir, local_path, remote_path))
    return tasks, skipped


def main():
    started = time.time()

    force = {x.lstrip("/") for x in os.environ.get("FORCE_UPLOAD", "").split(",") if x.strip()}
    rescan = "--rescan" in sys.argv

    if not rescan:
        manifest = load_manifest()
        if manifest:
            print("Использую манифест:", len(manifest), "файлов (--rescan для полного скана)")
    else:
        manifest = {}

    if not manifest:
        print("Индексирую удалённые файлы (первый запуск / --rescan)...")
        ftp0 = connect_with_retry()
        if ftp0 is None:
            print("Не удалось подключиться к FTP — деплой отменён")
            sys.exit(1)
        manifest = remote_index(ftp0)
        print("На сервере уже:", len(manifest), "файлов")
        try:
            ftp0.quit()
        except Exception:
            pass

    tasks, skipped = build_tasks(manifest, force)
    print("Нужно залить:", len(tasks), "| пропущено:", skipped)

    if tasks:
        threads_n = max(1, min(THREADS, len(tasks)))
        q = queue.Queue()
        for t in tasks:
            q.put(t)
        errors = []
        counters = {"uploaded": 0, "failures": 0}
        pool = [threading.Thread(target=worker, args=(q, errors, counters), daemon=True)
                for _ in range(threads_n)]
        for th in pool:
            th.start()
        for th in pool:
            th.join()
        q.join()

        if counters["failures"] == 0:
            new_manifest = dict(manifest)
            for (_remote_dir, _local_path, remote_path) in tasks:
                try:
                    new_manifest[remote_path] = os.path.getsize(_local_path)
                except Exception:
                    pass
            save_manifest(new_manifest)
        else:
            print("Есть ошибки — манифест не обновлён")

        for err in errors[:20]:
            print("  ОШИБКА", err[0], ":", err[1])
    else:
        counters = {"uploaded": 0, "failures": 0}

    elapsed = int(time.time() - started)
    print("ИТОГ: залито=%d, пропущено=%d, ошибок=%d, за %dс"
          % (counters["uploaded"], skipped, counters["failures"], elapsed))

    if counters["failures"]:
        sys.exit(1)


if __name__ == "__main__":
    main()
