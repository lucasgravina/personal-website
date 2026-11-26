# Travel map

The Travels dock icon opens this flat map inside the desktop, titled “Check out my travels.” `/map/` also works on phones and in its own tab.

## Adding trips over time

Published places live in `trips.json`. Add descriptions whenever ready; photos are stored under `assets/trips/` and referenced by relative path. No locations are inferred from photos or other personal data. The current list covers 14 requested countries, plus two US pins: Pittsburgh (“Home — where I’m from”) and Stanford (“School”). Switzerland appears once, and the original Budapest pin represents Hungary. Iceland and Serbia were removed at Lucas's request because they were only flight layovers. Dates are not displayed in the travel app; existing date metadata is retained in the JSON. Only the two user-provided home/school descriptions are filled in.

Country pins use approximate country reference coordinates, not claims about specific cities visited. Coordinates were checked against [Google's country reference table](https://developers.google.com/public-data/docs/canonical/countries_csv) and rounded. Pittsburgh is a city-level marker, not a residential address; Stanford marks the university campus. Nearby pins can be separated with the map's zoom controls.

The app opens at the same wide size as the other desktop apps, with a closer world view that excludes the poles. Small terracotta pins mark trips; the visible pin bodies are 12px with a larger click target. The right-hand resting pane lists countries with their flags in the original requested order under “Countries I've Backpacked/Traveled!”. Each `country` appears once; `countryCode` supplies its ISO two-letter flag, and `listLabel` optionally labels multiple stops within a country. The United States groups Home and School. Selecting a country or pin replaces the list with Where, About, and Photos. “← Countries” returns to the list without losing its scroll position. The window size and map scale stay fixed.

Lucas's introductory paragraph belongs in the empty `#travels-intro` paragraph in `map/index.html`, immediately below the title. It is hidden while empty; insert the supplied text there when ready. No placeholder biography is published. Closing and reopening Travels resets the map and list.

Add entries to the JSON array, for example (illustrative only, not a claim about Lucas’s travels):

```json
[
  {
    "id": "trip-slug",
    "title": "Trip title",
    "location": "Town, country",
    "lat": 46.0207,
    "lng": 7.7491,
    "bio": "A short story about the trip.",
    "photos": [
      {
        "src": "../assets/trips/trip-slug/photo.jpg",
        "alt": "Description of the photo",
        "caption": "Optional caption"
      }
    ]
  }
]
```

Only `id`, `title`, `lat`, and `lng` are required. IDs must be unique. Latitude is limited to -85 to 85 for the map projection; longitude is -180 to 180. By default, opening a trip keeps the current zoom; optional `zoom` overrides it (up to 18). Photo paths are relative to `/map/`; HTTPS image URLs also work. Empty descriptions display “To be added.” Dates are not rendered, even if a trip has a `date` field.

Commit the JSON and any added photos to the GitHub Pages branch to publish them. You can also send the locations, photos, and descriptions to your website assistant to add them. There is no visitor-facing editing or location tracking.

The map uses locally hosted Leaflet 1.9.4 (BSD-2-Clause, included in `assets/vendor/leaflet/LICENSE`) and OpenStreetMap’s standard raster tiles. Required OSM attribution and the Open Database License name remain visible as plain text; there are no outbound links in the map. Leaflet's optional on-screen credit is removed; its licence file is retained. Tiles load only when the Travels app opens; no offline prefetching or tile downloads are implemented.
