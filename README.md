# MoCo School Zone Home Finder

**[Open the website](https://mrwhinna-mw.github.io/MoCo-House-Shopping/)**

A static map of Montgomery County school zones with homes for sale (up to $1.3M) from RentCast.

## Setup
1. Create a new **public** GitHub repository and upload everything here to its `main` branch.
   Web upload can skip the hidden `.github` folder. If so, use **Add file → Create new file**,
   name it `.github/workflows/update-listings.yml`, and paste that file's contents.
2. Get a free API key at https://app.rentcast.io (read their API terms).
3. In the repository: **Settings → Secrets and variables → Actions → New repository secret**.
   Name `RENTCAST_API_KEY`, value = your key. Never put the key in a file.
4. **Settings → Pages**: deploy from branch `main`, folder `/ (root)`.
5. **Actions → Update listings → Run workflow**.

Listings then refresh every Thursday. Each refresh uses about 3 of the free plan's 50 monthly
requests. The script stops at 45 per month.

## Notes
- The page is public to anyone with the link, including which areas are highlighted as preferred.
- School zones are MCPS 2024-25; some assignments change in 2027-28.
- To change the price ceiling, edit `MAX_PRICE` in `fetch_listings.py` and the price menu in `index.html`.
