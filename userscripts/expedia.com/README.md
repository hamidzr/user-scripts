# Expedia Userscripts

Adds a row of cross-check link pills under the hotel name on Expedia property pages, opening the same hotel or area on travel sites with your stay dates.

## What it does

- adds a row of icon link pills under the hotel name on Expedia property pages
- links to the same hotel on Google, Google Travel, Google Maps, Booking.com, TripAdvisor, Super.com, Hostelworld, Airbnb, and Hotel Launcher, with Expedia left out
- builds each link from the property name, address, city, and country, plus coordinates when the page has them
- carries over check-in and check-out dates and the adult count from the URL when present
- collapses to icons only when the row would wrap, restoring labels when it fits again
- updates when you switch hotels or dates without a reload
- shows nothing if the property name cannot be read

The TripAdvisor link goes through Google's I'm Feeling Lucky search, so the Google Feeling Lucky Redirect script skips Google's redirect notice.

Runs on `www.expedia.com` hotel property pages.

## Limitations

- depends on Expedia's page markup and schema.org fields, which can change
- dates and guests only carry over when Expedia puts them in the page URL
