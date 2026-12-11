# HAKOT

**Hauling Alerts and Key Operations Tracker for the City of San Pedro, Laguna**

HAKOT is a clickable mock-up of a smart garbage-collection system. It was made for an STS finals pitch (Group 1, Environmental Innovation).

> **This is not a real app.** Every truck, GPS position, route, weight reading, household and report is simulated for demonstration. The depot and the materials recovery facility (MRF) are invented locations. The app is not connected to the City of San Pedro, its CENRO or any barangay.

## What it shows

Several connected screens share one live simulation on a real street map of San Pedro, built from OpenStreetMap data.

- **Resident app:**
  - Shows where the truck is and when it should arrive.
  - Lets the resident tap "My bin is full".
  - Lets them report a missed pickup and rate the collection.
  - Lets them report illegal dumping with a photo and location.
- **Driver app (in the style of a navigation app):**
  - Turn-by-turn directions with a heading-up, tilted map.
  - Marks stops as collected or skipped.
  - Reports flooded or closed roads and reroutes around them.
  - Sends an SOS when the truck breaks down.
- **City / barangay dashboard:**
  - Live truck positions and truck loads.
  - Bin-full requests and missed pickups.
  - Weekly collected-stop tracker and resident ratings.
  - Illegal-dumping reports.
  - Emergencies, with suggestions for reassigning stops to other trucks.
- **Presenter panel:** hidden, for running the pitch.

The mock data covers 6 barangays, about 78 anonymous households (coded like "Household SA-07") and 5 trucks. Everything collected is one mixed-garbage stream; the mock-up does not include waste segregation.

## Running it

Open `HAKOT.html` in any modern browser. It is a single self-contained file:
- It needs no internet connection and makes no network requests.
- Fonts and map data are embedded in the file.
- It can be shared as a normal file attachment.

### Presenter controls

| Key | Action |
| --- | --- |
| `P` | Open or close the presenter panel |
| `→` or `N` | Next pitch step (11 steps) |
| `←` | Previous pitch step |
| `Space` | Play or pause the simulation |
| `B` | Change the background (soft, light, white, dark) |

To open a single screen directly, add `#driver` or `#dashboard` to the end of the file's address.

## Development

The app uses plain HTML, CSS and JavaScript with no framework and no dependencies. Building it needs Python 3. The tests need Node.js and Playwright with Chromium.

```
src/
  app.js       simulation, routing, rendering (all app logic)
  style.css    styles and theme
  body.html    page markup
  fonts.css    embedded fonts (base64 woff2)
  city.json    map data derived from OpenStreetMap
osm/           scripts that turned the OpenStreetMap export into city.json
build.py       inlines src/ into one file: index.html
tests/         Playwright regression tests
CLAUDE.md      project rules and design decisions
```

Build the app:

```bash
python3 build.py
```

This writes `index.html`. `HAKOT.html` is the copy for sharing.

Rebuild the app and run all the regression tests:

```bash
tests/run.sh
```

It rebuilds `index.html`, refreshes `HAKOT.html` and runs the 7 test scripts. Each one should print `PASS`. Screenshots are saved to `tests/out/`.

## Credits

- **Map data:** © OpenStreetMap contributors, available under the [Open Database License](https://www.openstreetmap.org/copyright).
- **Fonts:** Plus Jakarta Sans and Poppins, under the SIL Open Font License.
