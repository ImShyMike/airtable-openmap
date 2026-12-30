# Open map

An Airtable extension that shows records on a map. It doesn't need an API key.

Your table needs a latitude field and a longitude field. Everything else is optional.

## Map types

- **Dots:** one dot per record
- **Clusters:** nearby dots join up, and split apart when you zoom in
- **Heatmap:** shows where records are concentrated
- **Countries:** colors each country by how many records are in it

Click a dot, a cluster or a country to open its records.

## Hiding exact locations

**Location detail** moves each dot to the middle of a grid square, so people in the same square
share one spot. **Limit zoom** stops the map from zooming in further than that.

This only changes what the map shows. Anyone who can open the base can still see the coordinates in
the table.

## Development

```sh
npm install
npm test
command block run
```

In fish, `block` is a builtin, so you need the `command` part.

## Credits

Map tiles come from [OpenFreeMap](https://openfreemap.org), with data from
[OpenStreetMap](https://www.openstreetmap.org/copyright). The map is drawn by
[MapLibre](https://maplibre.org), and country shapes come from
[Natural Earth](https://www.naturalearthdata.com).
