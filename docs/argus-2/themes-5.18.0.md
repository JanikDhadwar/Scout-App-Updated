# Argus 5.18.0: themes

Settings has a Theme section. Background is Dark (the default), Light, Black or Match this device. Buttons and links is Red (the default), Orange, Green or Purple. Blue is left out because it would sit beside the blue alliance.

- `src/argus/themes.css` holds every color as a token. The other stylesheets and the older scouting pages now read those tokens instead of fixed values. Near-identical dark shades were merged, so a few borders and labels in the default theme moved by a barely visible amount.
- `src/argus/theme.js` saves the choice in this browser (`argus:theme`), follows the device setting and other tabs, and updates the browser bar color. Nothing is sent to the server, so there is no database change.
- `public/theme-boot.js` applies the saved theme before the first paint. It is a separate file because the security policy blocks inline scripts.
- The field drawing canvas keeps its dark background in every theme, because the drawing is saved into the report. Exported PDF and PowerPoint files and the sample pictures on the welcome page are also unchanged.

`theme.test.js` checks text contrast (4.5:1) for all 12 combinations, that accents leave alliance colors alone, that the two theme scripts agree, and that no stylesheet goes back to fixed colors. Set `QA_THEME=light:green` (or any other pair) to run the accessibility suite in that theme.
