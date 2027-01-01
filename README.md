# airtable-openmap

A better airtable map extension! (no api key needed)

## Requirements

A table with a latitude field and a longitude field

## Map types

- **Dots:** one dot per record
- **Clusters:** nearby dots join up, and split apart when you zoom in
- **Heatmap:** shows where records are concentrated
- **Countries:** colors each country by how many records are in it

**Automatic** (the default) shows dots, or clusters if there are more than 10,000 records

Click a dot or a country to open its records (you can turn this off in settings)

In an interface, you also need to turn on record details for the table in Airtable's properties panel

**Lock map type** hides the buttons, so the map stays on the type you picked

## Hiding exact locations

**Location detail** splits the map into squares and moves each dot to a random spot inside its square.
**Limit zoom** stops the map from zooming in further than the square.

## Development

```sh
npm install
npm test
block run
```

There are two extensions that share the same code:

- **Base extension** (Data tab): run `block` commands in the main folder
- **Interface extension** (custom element): run `block` commands in the `interface` folder

Each one has its own `.block/remote.json`, with its own extension ID.

In the [fish shell](https://fishshell.com), `block` is a builtin, so you need to add `command` before `block`

## Credits

- Map tiles from [OpenFreeMap](https://openfreemap.org) (data from [OpenStreetMap](https://www.openstreetmap.org/copyright))
- Map library from [MapLibre](https://maplibre.org)
- Country shapes come from [Natural Earth](https://www.naturalearthdata.com)
