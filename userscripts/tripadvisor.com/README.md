# TripAdvisor Userscripts

Adds a row of cross-check link pills under the hotel name on TripAdvisor hotel pages, opening the same hotel or area on travel sites with your stay dates.

## What it does

- adds a row of icon link pills under the hotel name on TripAdvisor hotel pages
- links to the same hotel on Google, Google Travel, Google Maps, Booking.com, Expedia, Super.com, Hostelworld, Airbnb, and Hotel Launcher, with TripAdvisor left out
- reads the property name, address, city, and country from the page's JSON-LD, breadcrumbs, and URL, with the heading as a fallback
- carries over check-in and check-out dates and the adult count when they are in the URL
- collapses to icons only when the row would wrap, restoring labels when it fits again
- updates when you switch hotels or dates without a reload
- shows nothing if the property name cannot be read

Runs on `www.tripadvisor.com/Hotel_Review-*` pages.

## Limitations

- depends on TripAdvisor's page markup and JSON-LD, which can change
- dates and guests usually live in page state rather than the URL, so they only carry over when the URL includes them
