import pathlib
d=pathlib.Path(__file__).parent
css=(d/'src/fonts.css').read_text()+(d/'src/style.css').read_text(); body=(d/'src/body.html').read_text(); js=(d/'src/app.js').read_text().replace("'use strict';","'use strict';\nconst CITY="+(d/'src/city.json').read_text().strip().replace('</','<\\/').replace('<!--','<\\!--')+";",1)
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>HAKOT · Hauling Alerts and Key Operations Tracker</title>
<meta name="claude:search" content="HAKOT (Hauling Alerts and Key Operations Tracker): a clickable mock-up of a garbage collection tracker for the City of San Pedro, Laguna, with three linked interfaces: a resident phone app, a driver phone app and a city or barangay dashboard. A map of San Pedro, Laguna built from OpenStreetMap street data shows simulated garbage trucks moving, weight-sensor loads, bin-full requests, missed-pickup reports and truck reassignment. Includes a presenter control panel for a live pitch demo.">
<style>
{css}
</style>
</head>
<body>
{body}
<script>
{js}
</script>
</body>
</html>
'''
(d/'index.html').write_text(html)
print(len(html))
