"""Pull active for-sale listings from RentCast, tag each with its 2024-25 school zones,
and write data/listings.json. Needs RENTCAST_API_KEY in the environment."""
import datetime as dt
import json, os, sys
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from shapely.geometry import Point, shape

MAX_PRICE = 1_300_000
MONTHLY_CAP = 45   # free plan includes 50 requests; this leaves a margin
# (latitude, longitude, radius in miles) around the preferred zones
AREAS = [(39.1432, -77.1249, 3.2), (39.0668, -77.1407, 4.3), (39.0083, -77.0411, 3.8)]
DATA = Path(__file__).parent / "data"


def load(name, default):
    p = DATA / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def save(name, obj):
    (DATA / name).write_text(json.dumps(obj, separators=(",", ":")), encoding="utf-8")


def request(key, params, usage, month):
    if usage.get(month, 0) >= MONTHLY_CAP:
        sys.exit(f"Stopped: {MONTHLY_CAP} requests already used in {month}.")
    usage[month] = usage.get(month, 0) + 1
    save("usage.json", usage)  # count it even if the call fails
    req = Request("https://api.rentcast.io/v1/listings/sale?" + urlencode(params),
                  headers={"X-Api-Key": key, "Accept": "application/json"})
    try:
        with urlopen(req, timeout=60) as r:
            return json.load(r)
    except HTTPError as e:
        if e.code == 404:  # no results for this search
            return []
        sys.exit(f"RentCast returned HTTP {e.code}: {e.read()[:300]!r}")


def tag(raw, polys):
    """Keep homes within budget that fall inside an MCPS elementary zone."""
    homes = []
    for r in raw:
        price, lat, lon = r.get("price"), r.get("latitude"), r.get("longitude")
        if not price or price > MAX_PRICE or lat is None or lon is None:
            continue
        if r.get("propertyType") == "Land":
            continue
        pt = Point(lon, lat)
        found = {lv: next((p for p, g in polys[lv] if g.covers(pt)), None) for lv in polys}
        if not found["ES"]:
            continue
        # Listing agent contact details are deliberately not kept.
        h = {"address": r.get("formattedAddress", ""), "price": price, "lat": lat, "lon": lon,
             "beds": r.get("bedrooms"), "baths": r.get("bathrooms"), "sqft": r.get("squareFootage"),
             "year": r.get("yearBuilt"), "type": r.get("propertyType"),
             "days": r.get("daysOnMarket"), "preferred": found["ES"]["preferred"]}
        for lv in found:
            f = found[lv] or {}
            h[lv], h[lv + "_stars"] = f.get("name", ""), f.get("stars")
        homes.append(h)
    return sorted(homes, key=lambda h: h["price"])


def main():
    key = os.environ.get("RENTCAST_API_KEY", "").strip()
    if not key:
        sys.exit("Set RENTCAST_API_KEY first.")
    zones = load("zones.json", None)
    polys = {lv: [(f["properties"], shape(f["geometry"])) for f in z["features"]]
             for lv, z in zones.items()}
    usage = load("usage.json", {})
    today = dt.date.today()
    month = today.strftime("%Y-%m")
    seen = {}
    for lat, lon, radius in AREAS:
        offset = 0
        while True:
            batch = request(key, {"latitude": lat, "longitude": lon, "radius": radius,
                                  "status": "Active", "price": f"*:{MAX_PRICE}",
                                  "limit": 500, "offset": offset}, usage, month)
            for r in batch:
                seen[r.get("id") or r.get("formattedAddress")] = r
            if len(batch) < 500:
                break
            offset += 500
    homes = tag(seen.values(), polys)
    save("listings.json", {"updated": today.isoformat(), "maxPrice": MAX_PRICE, "homes": homes})
    print(f"{len(homes)} homes saved. {usage[month]} RentCast requests used in {month}.")


if __name__ == "__main__":
    main()
