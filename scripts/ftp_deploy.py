#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Деплой dist/ на Masterhost по FTP (CI). Параметры из env:
FTP_HOST, FTP_USER, FTP_PASS, REMOTE_DIR (например /33navesa.ru/www).
Пропускает файлы, уже залитые с тем же размером (резюме).
FORCE_UPLOAD: список относительных путей (от dist, через запятую),
которые заливаются ВСЕГДА, даже если размер совпал."""
import os
import sys
import time
from ftplib import FTP

HOST = os.environ.get("FTP_HOST", "")
USER = os.environ.get("FTP_USER", "")
PWD = os.environ.get("FTP_PASS", "")
LOCAL = os.path.abspath("dist")
REMOTE = os.environ.get("REMOTE_DIR", "/33navesa.ru/www")

if not (HOST and USER and PWD):
    print("Нет FTP_HOST/FTP_USER/FTP_PASS в окружении")
    sys.exit(1)
if not os.path.isdir(LOCAL):
    print("НЕТ ЛОКАЛЬНОЙ ПАПКИ:", LOCAL)
    sys.exit(1)


def remote_index(ftp):
    """{путь: размер} всех файлов под REMOTE."""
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


def main():
    started = time.time()
    ftp = FTP()
    try:
        ftp.connect(HOST, 21, timeout=40)
        ftp.login(USER, PWD)
    except Exception as exc:
        print("Не удалось подключиться к FTP:", exc)
        sys.exit(1)
    ftp.set_pasv(True)
    print("Подключён к", HOST)
    print("Индексирую удалённые файлы...")
    existing = remote_index(ftp)
    print("На сервере уже:", len(existing), "файлов")

    force = {x.lstrip("/") for x in os.environ.get("FORCE_UPLOAD", "").split(",") if x.strip()}

    uploaded = skipped = failures = 0
    for root, dirs, files in os.walk(LOCAL):
        rel = os.path.relpath(root, LOCAL)
        remote_dir = REMOTE if rel == "." else REMOTE + "/" + rel.replace(os.sep, "/")
        try:
            ftp.mkd(remote_dir)
        except Exception:
            pass
        for f in files:
            local_path = os.path.join(root, f)
            remote_path = remote_dir + "/" + f
            try:
                lsize = os.path.getsize(local_path)
            except Exception:
                continue
            rel_local = f if rel == "." else rel.replace(os.sep, "/") + "/" + f
            # HTML всегда заливаем заново: сравнение по размеру пропустит файл,
            # если новый и старый случайно совпали по размеру (напр. index.html)
            always = rel_local.endswith(".html") or rel_local in force
            if remote_path in existing and existing[remote_path] == str(lsize) and not always:
                skipped += 1
                continue
            try:
                with open(local_path, "rb") as fh:
                    ftp.storbinary("STOR " + remote_path, fh, blocksize=65536)
                uploaded += 1
            except Exception as exc:
                failures += 1
                print("  ОШИБКА", remote_path, ":", exc)
            if uploaded and uploaded % 100 == 0:
                print("  ... залито", uploaded, "за", int(time.time() - started), "с")

    elapsed = int(time.time() - started)
    print("ИТОГ: залито=%d, пропущено=%d, ошибок=%d, за %dс" % (uploaded, skipped, failures, elapsed))
    ftp.quit()
    if failures:
        sys.exit(1)


if __name__ == "__main__":
    main()
