# Expedia Userscripts

Two userscripts for Expedia hotels: nightly prices with taxes and fees and review-aware scores, plus links to cross-check a hotel on other travel sites.

## Expedia Price & Score

Shows what a night really costs and how well supported each rating is on Expedia hotel pages.

- shows the price per night with taxes and fees, worked out from the total and your dates, and labels Expedia's own nightly price "before taxes"
- adds a score pill next to each rating: a 95% lower bound on the 1-10 guest rating given its review count, so a few perfect reviews do not outrank hundreds of good ones
- colors each pill relative to the other results on the page; hover for the rating, review count, page rank, and price against the page median
- adds a **Sort by** control: Site order (default), Score, or Score + price, which nudges the score up for cheaper results and down for pricier ones
- adds a **Min reviews** input that hides results with fewer reviews and leaves them out of scoring; results without a rating stay

Runs on `www.expedia.com` hotel search and property pages.

## Expedia Hotel Links

Adds a row of links under the hotel name on property pages, so you can check the same hotel elsewhere.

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

- prices are read from Expedia's English pages with the currency before the amount, and need the total and your dates on the page
- scores and sorting cover the results loaded so far
- depends on Expedia's page markup and schema.org fields, which can change
- dates and guests only carry over when Expedia puts them in the page URL

## Storage

- `lb-sort-expedia` (localStorage): the chosen sort
- `lb-sort-expedia-min-reviews` (localStorage): the minimum review count filter
