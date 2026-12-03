#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Удаление файлов с Masterhost по FTP.

Список путей (относительно REMOTE_DIR) читается из delete_paths.txt.
Используется CI-деплоем, чтобы физически удалить с хоста файлы,
которых больше нет в dist/ (FTP-заливка сама ничего не удаляет).
"""
import os
import sys
from ftplib import FTP

HOST = os.environ.get("FTP_HOST", "")
USER = os.environ.get("FTP_USER", "")
PWD = os.environ.get("FTP_PASS", "")
REMOTE = os.environ.get("REMOTE_DIR", "/33navesa.ru/www").rstrip("/")
LIST = os.path.join(os.path.dirname(os.path.abspath(__file__)), "delete_paths.txt")

if not (HOST and USER and PWD):
    print("Нет FTP_HOST/FTP_USER/FTP_PASS в окружении")
    sys.exit(1)

with open(LIST, encoding="utf-8") as f:
    paths = [ln.strip() for ln in f if ln.strip()]

ftp = FTP()
ftp.connect(HOST, 21, timeout=40)
ftp.login(USER, PWD)
ftp.set_pasv(True)

ok = skip = fail = 0
for rel in paths:
    rp = REMOTE + "/" + rel
    try:
        ftp.delete(rp)
        ok += 1
        print("DEL", rp)
    except Exception as exc:
        msg = str(exc)
        if "550" in msg or "not found" in msg.lower():
            skip += 1
            print("SKIP (нет файла)", rp)
        else:
            fail += 1
            print("ERR", rp, msg)

# попытка удалить опустевшие директории (снизу вверх), ошибки игнорируем
dirs = set()
for rel in paths:
    parts = rel.split("/")[:-1]
    while parts:
        dirs.add("/".join(parts))
        parts.pop()
for d in sorted(dirs, key=lambda x: -x.count("/")):
    rp = REMOTE + "/" + d
    try:
        ftp.delete(rp)
        print("RMDIR", rp)
    except Exception:
        pass

ftp.quit()
print("deleted=%d skipped=%d failed=%d" % (ok, skip, fail))
sys.exit(1 if fail else 0)
