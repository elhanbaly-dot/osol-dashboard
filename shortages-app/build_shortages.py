#!/usr/bin/env python3
"""Build slim shortages data from the main Osool dashboard data.json.
Source inventory comes from Dawatech read-only sync (existing 04:00 job).
Run after each Dawatech sync; publish data.json next to index.html.
Shortage = qtyOnHand <= 5. NOTE: Dawatech export excludes zero-qty rows,
so fully out-of-stock items do not appear until export includes them.
"""
import json, pathlib
SRC = pathlib.Path.home()/"workspace/osol-dashboard-sync/data.json"
OUT = pathlib.Path(__file__).with_name("data.json")
d = json.loads(SRC.read_text(encoding="utf-8"))
inv = [r for r in d.get("inventory", []) if r.get("categoryKey") != "services"]
by_sku = {}
for r in inv:
    by_sku.setdefault(r["sku"], {})[r["branchId"]] = r["qtyOnHand"]
branches = {}
for b in ("branch1", "branch2"):
    other = "branch2" if b == "branch1" else "branch1"
    rows = []
    for r in inv:
        if r["branchId"] != b or r["qtyOnHand"] > 5:
            continue
        rows.append({
            "name": r["itemName"], "sku": r["sku"], "cat": r.get("categoryKey", "all"),
            "qty": r["qtyOnHand"], "otherQty": by_sku.get(r["sku"], {}).get(other),
            "unitCost": r.get("unitCost"),
        })
    rows.sort(key=lambda x: (0 if x["cat"] == "medicine" else 1, x["qty"], x["name"]))
    branches[b] = rows
out = {"updatedAt": d.get("meta", {}).get("inventoryUpdatedAt"),
       "source": "دوا تك — المخزون (قراءة فقط)",
       "branches": branches,
       "counts": {b: {"le2": sum(r["qty"] <= 2 for r in rows),
                      "b35": sum(3 <= r["qty"] <= 5 for r in rows),
                      "transfer": sum((r["otherQty"] or 0) >= 10 for r in rows)}
                  for b, rows in branches.items()}}
OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
print(out["updatedAt"], out["counts"], OUT.stat().st_size)
