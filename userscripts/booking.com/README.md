# Booking.com Userscripts

Three userscripts for Booking.com: review-aware scores on search results, links to cross-check a hotel elsewhere, and free-text searches that keep dates.

## Booking Listing Score

Adds a review-aware score pill to each result on Booking.com search pages.

- combines the guest rating and the number of reviews into one score, so a 9.0 from 12 reviews does not outrank a 9.0 from 2,000
- colors each pill relative to the other results on the page (red to yellow to green)
- shows the score on Booking's own 1-10 scale next to the property title: a 95% lower bound on the guest rating given its review count, so a 9.3 from 1,500 reviews stays about 9.2 while an 8.2 from 12 reviews shows 6.1; hover for the rating, review count, and page rank
- also marks every priced map pin with a score pill, using the rating and review count Booking already sends for that pin, so no extra requests (grey pins for properties unavailable on your dates get none)
- adds a **Sort by** control at the bottom left: Site order (default), Score, or Score + price, which nudges the score up for results cheaper than the page median and down for pricier ones, capped so price never outweighs quality
- adds a **Min reviews** input next to Sort by: results with fewer reviews are hidden from the list and the map pins and left out of scoring and sorting, so a thinly reviewed place cannot crowd the page; clear it to bring them back, and the control shows how many are hidden
- when you searched for one property by name, that property keeps its score pill and stays on top: sorting and the min-reviews filter apply only to the "Looking for more options?" alternatives below it
- re-scores as you scroll, filter, or load more results

![Booking Listing Score pill on a search result](./demo/booking-score-card.jpg)

Runs on Booking.com search results pages in any language (`searchresults.html`, `searchresults.en-gb.html`, ...).

## Booking Hotel Links

Adds a row of search links under the property header on Booking.com hotel pages, so you can cross-check the same property elsewhere. The same row also shows on the checkout page (`book.html`), under the property name in the booking summary, so you can check alternatives before you pay.

- links to Hotel Launcher (finds the same property on Google Hotels, Booking.com, Expedia, and Super.com), Google, Google Travel, Google Maps, Expedia, TripAdvisor, and Super.com
- the TripAdvisor link goes through Google's I'm Feeling Lucky, so it opens the hotel's TripAdvisor page (the Google Feeling Lucky Redirect script skips Google's redirect notice)
- builds the query from the property name, address, and city
- carries over your check-in and check-out dates and guest count where the target site supports them

![Booking Hotel Links bar under the property header](./demo/booking-hotel-links-bar.jpg)

Runs on `booking.com/hotel/*` and on the checkout pages at `secure.booking.com/book.html` and `www.booking.com/book.html`.

## Booking Search Resolver

Turns a free-text Booking.com search link into a real destination search, so the results keep your dates and guests.

- runs when a search results page opens with a typed place or hotel name (`ss`) but no destination id, as Hotel Launcher and other search links do
- looks the text up with Booking's own destination autocomplete and reloads the page with the matching destination
- tries once per URL, so a bad match never loops, and does nothing when Booking already shows results
- also marks itself as installed on the Hotel Launcher page

Runs on Booking.com search results pages.

## Limitations

- scores are relative to the results currently loaded on the page
- map pin scores are matched by price, so pins sharing a price show an averaged score
- price parsing expects dollar amounts
- sorting reorders the results already loaded; results loaded later join the order on the next pass

## Storage

- `lb-sort-booking` (localStorage): the chosen sort
- `lb-sort-booking-min-reviews` (localStorage): the minimum review count filter

## Related

Planning a multi-stop trip? [Roamline](https://roamline.lbyte.app) compares routes and plans dates with the people you travel with.
