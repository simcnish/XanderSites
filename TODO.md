# TODO

## Pipeline improvements

- [ ] Write a script to download and self-host the TrustATrader logo images locally
      - Logo URLs in `branding.logoUrl` currently point to `assets.trustatrader.com` CDN
      - Risk: images may break if TrustATrader removes or rotates them
      - Script should download each logo into `data/plumbers/datchet/logos/` and update the JSON files to use local paths
