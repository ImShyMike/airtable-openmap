# airtable-openmap

A better airtable map extension! (no api key needed)

## Requirements

A table with a latitude field and a longitude field

## Map types

- **Dots:** one dot per record
- **Clusters:** nearby dots join up, and split apart when you zoom in
- **Heatmap:** shows where records are concentrated
- **Countries:** colors each country by how many records are in it

Click a dot or a country to open its records (you can turn this off in settings)

## Hiding exact locations

**Location detail** splits the map into squares and moves each dot to a random spot inside its square.
**Limit zoom** stops the map from zooming in further than the square.

## Development

```sh
npm install
npm test
block run
```

In the [fish shell](https://fishshell.com), `block` is a builtin, so you need to add `command` before `block`

## Credits

- Map tiles from [OpenFreeMap](https://openfreemap.org) (data from [OpenStreetMap](https://www.openstreetmap.org/copyright))
- Map library from [MapLibre](https://maplibre.org)
- Country shapes come from [Natural Earth](https://www.naturalearthdata.com)
