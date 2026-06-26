"""Gerçek-zaman köprüsü — WebSocket + Redis pub/sub.

Senkron REST rotaları `cache.publish_event(channel, payload)` ile olay yayınlar
(Redis'e). Bu Hub (async) `rt:*` kalıbını dinler ve ilgili kanala abone açık
WebSocket istemcilerine iletir. Böylece çok-örnekli (yatay ölçek) dağıtımda da
mesaj/bildirim doğru istemciye ulaşır.

Kanallar:
  • `match:{id}`  — o sohbete bakan iki taraf (canlı mesaj)
  • `user:{uid}`  — o kullanıcıya bildirim (yeni eşleşme vb.)

Redis yoksa: tek örnek içinde bellek-içi yayın çalışır (publish_event no-op olduğu
için cross-thread iletim olmaz; aynı süreçteki WS'ler `broadcast_local` ile beslenir).
"""

from __future__ import annotations

import asyncio
import os

from fastapi import WebSocket

_REDIS_URL = os.environ.get("REDIS_URL", "")


class Hub:
    def __init__(self) -> None:
        self._local: dict[str, set[WebSocket]] = {}
        self._lock = asyncio.Lock()
        self._redis = None
        self._reader: asyncio.Task | None = None
        self._started = False

    async def _ensure_started(self) -> None:
        if self._started:
            return
        self._started = True
        if not _REDIS_URL:
            return
        try:
            import redis.asyncio as aioredis

            self._redis = aioredis.from_url(_REDIS_URL, decode_responses=True)
            pubsub = self._redis.pubsub()
            await pubsub.psubscribe("rt:*")
            self._reader = asyncio.create_task(self._listen(pubsub))
        except Exception:
            self._redis = None

    async def _listen(self, pubsub) -> None:
        try:
            async for msg in pubsub.listen():
                if msg.get("type") != "pmessage":
                    continue
                channel = str(msg["channel"]).split("rt:", 1)[-1]
                await self._broadcast_local(channel, str(msg["data"]))
        except Exception:
            pass

    async def connect(self, ws: WebSocket, channels: list[str]) -> None:
        await ws.accept()
        await self._ensure_started()
        async with self._lock:
            for ch in channels:
                self._local.setdefault(ch, set()).add(ws)

    async def disconnect(self, ws: WebSocket, channels: list[str]) -> None:
        async with self._lock:
            for ch in channels:
                conns = self._local.get(ch)
                if conns:
                    conns.discard(ws)
                    if not conns:
                        self._local.pop(ch, None)

    async def _broadcast_local(self, channel: str, data: str) -> None:
        for ws in list(self._local.get(channel, ())):
            try:
                await ws.send_text(data)
            except Exception:
                pass


hub = Hub()
