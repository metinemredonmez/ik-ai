#!/usr/bin/env python3
"""İK copilot dumanı (smoke) — pytest gerektirmez.

Çalıştır:  ./.venv/bin/python scripts/smoke_copilot.py

Çevrimdışı yolu (sağlayıcı yok) uçtan uca doğrular: durum, veriye-dayalı yanıt,
yetenek-temelli odak (grounding) ve SSE akışı. Sağlayıcı tanımlıysa gerçek yanıt
döner; bu betik yine de yapısal güvenceleri kontrol eder.
"""

import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import backend.db as db          # noqa: E402
import backend.copilot as cop    # noqa: E402


def main() -> int:
    db.init_db()
    conn = db.connect()
    try:
        st = cop.status()
        assert {"enabled", "provider", "model", "reason"} <= set(st), st
        print("status:", st)

        # 1) yetenek-temelli soru → odak (focus) ve veriye dayalı yanıt
        res = cop.ask(conn, "FastAPI bilen kaç adayımız var?")
        assert res.get("answer"), "yanıt boş olmamalı"
        if not st["enabled"]:
            assert res["ai"] is False
            assert "aday" in res["answer"], "çevrimdışı yanıt canlı veriyi içermeli"
        print("\nask ai=%s:\n%s" % (res["ai"], res["answer"]))

        # 2) SSE akışı: meta → delta* → done
        gen = cop.stream_events(conn, "React adaylarını özetle")
        meta = done = None
        deltas = []
        for ev in gen():
            line = ev.strip()
            if not line.startswith("data: "):
                continue
            m = json.loads(line[6:])
            if "meta" in m:
                meta = m["meta"]
            elif "done" in m:
                done = m
            elif "delta" in m:
                deltas.append(m["delta"])
        assert meta and done, "meta ve done olayları gelmeli"
        assert deltas, "en az bir delta gelmeli"
        if not st["enabled"]:
            assert meta["focus"] == "skill", "bilinen yetenek odağı yakalanmalı"
        print("\nstream: %d delta, focus=%s, ai=%s" % (len(deltas), meta["focus"], meta["ai"]))

        print("\nOK — İK copilot (copilot-core) çalışıyor.")
        return 0
    finally:
        conn.close()


if __name__ == "__main__":
    raise SystemExit(main())
