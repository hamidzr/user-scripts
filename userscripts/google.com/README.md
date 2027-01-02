# Google Userscripts

Shortcuts for Google Travel, Flights, Maps and Search: hotel cross-links, list export, destination weather, Roamline trip saving, and lucky redirects.

## Google Travel Links

Adds quick search links to the header of a hotel page on `google.com/travel/*`.

- adds Launcher, Booking, Expedia, and Super buttons right under the hotel name
- builds each link from the hotel name, address, city, and country on the page
- carries over check-in and check-out dates and the adult count when Google Travel shows them
- updates when you move between hotels without a page reload
- shows nothing if the hotel name or location cannot be read

![Google Travel Links screenshot](./demo/google-travel-booking-super-links.jpg)

## Google Maps Hotel Links

Adds a row of icon link pills to Google Maps place panels for hotels and other lodgings.

- appears under the place name and rating when the category reads as lodging, and stays out of the way elsewhere
- links to the same hotel on Hotel Launcher, Google, Google Travel, Booking.com, Expedia, TripAdvisor, Super.com, Hostelworld, and Airbnb, leaving out Google Maps itself
- builds each link from the place name, address, coordinates, and stay details in the Maps URL
- carries over check-in, check-out, and guest count when the URL has them
- collapses to icons only when the row would wrap, restoring labels when it fits again
- updates when you switch places without a page reload
- shows nothing if the place name cannot be read

## Google Maps List Export

Copies the places in a Google Maps results list as a table you can paste into a spreadsheet.

- adds a small bar above the search results with a copy button
- copies each place's name, rating, review count, price, category, address, phone, opening status, review quote, coordinates, place ID, and Maps link, leaving out columns with no values
- "Open each for details" clicks through the places one at a time to add the website, booking and menu links, weekly hours, full address, plus code, description, listed offers with prices, star counts, and common review topics
- tries a place that loads too slowly once more at the end
- shows progress, can be stopped at any point, and keeps what it has read until you reload the page
- never clicks sponsored results, and lists a place once when it also shows up as an ad
- sends nothing anywhere; the table only goes to your clipboard

## Google Flights Roamline Climate

Shows the usual weather for your travel month on Google Flights Explore, from [Roamline](https://roamline.lbyte.app)'s monthly climate averages.

- adds a line under each destination card: temperature range, rainy days, and sunshine for the month the trip starts
- adds a short version to the price labels on the map
- works for flexible and specific-date searches, taking the month from the date field when cards carry no date
- tells same-name cities apart by where Google puts them on the map (Valencia, Spain, not Venezuela), and falls back to the closest Roamline town for an island or a name Roamline spells differently, naming that town on the card and marking the map label with ≈
- links each card to the city's Roamline page
- shows Fahrenheit for US English browsers and Celsius everywhere else
- needs no account; it reads Roamline's public climate data and caches it for a day

## Add to Roamline

Adds an "Add to Roamline" button to Google Maps place pages, so a place you find on the map goes straight into a [Roamline](https://roamline.lbyte.app) trip.

- sends the open place to a trip's pool of ideas, or to the end of one of its routes
- remembers the last trip and route you picked
- keeps only the place's name, its category, its point, and Google's place id
- signs in with a Roamline token you create under Agent access, kept in your userscript manager's storage
- is built and served by Roamline itself, so it updates with each Roamline release

## Google Feeling Lucky Redirect

Skips the results page for "Feeling Lucky" style searches.

- on `www.google.com/search?q=...` pages opened by the I'm Feeling Lucky button (the `btnI` parameter), opens the first result automatically
- on `www.google.com/url?q=...` redirect pages, jumps straight to the target URL
- only follows `http` and `https` links; anything else stays on Google

## Limitations

- Google Travel Links only works on individual hotel pages, not on search result lists
- Google Maps Hotel Links only appears on place panels whose category reads as lodging
- Google Maps List Export copies the results the list has loaded, so scroll down first to include more; opening each place takes about 5 to 10 seconds
- the Roamline scripts need roamline.lbyte.app to be reachable, and Add to Roamline needs a free Roamline account
- all of them depend on Google's page markup, which can change
