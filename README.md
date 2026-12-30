# Open map

An Airtable extension that shows records on a map. It doesn't need an API key.

Your table needs a latitude field and a longitude field. Everything else is optional.

## Map types

- **Dots:** one dot per record
- **Clusters:** nearby dots join up, and split apart when you zoom in
- **Heatmap:** shows where records are concentrated
- **Countries:** colors each country by how many records are in it

Click a dot or a country to open its records. You can turn this off in the settings.

## Hiding exact locations

**Location detail** splits the map into squares and moves each dot to a random spot inside its
square. The spot stays the same every time. **Limit zoom** stops the map from zooming in further
than the square.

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
