# Booking.com Userscripts

Userscripts for Booking.com: review-aware scores, links to cross-check a hotel elsewhere, full-screen photo zoom, saved filters, and searches that keep dates.

## Booking Listing Score

Adds a review-aware score pill to each result on Booking.com search pages.

- combines the guest rating and the number of reviews into one score, so a 9.0 from 12 reviews does not outrank a 9.0 from 2,000
- colors each pill relative to the other results on the page (red to yellow to green)
- shows the score on Booking's own 1-10 scale next to the property title: a 95% lower bound on the guest rating given its review count, so a 9.3 from 1,500 reviews stays about 9.2 while an 8.2 from 12 reviews shows 6.1; hover for the rating, review count, and page rank
- also marks every priced map pin with a score pill, using the rating and review count Booking already sends for that pin, so no extra requests (grey pins for properties unavailable on your dates get none)
- adds a **Sort by** control at the bottom left: Site order (default), Score, or Score + price, which nudges the score up for results cheaper than the page median and down for pricier ones, capped so price never outweighs quality
- adds a **Min reviews** input next to Sort by: results with fewer reviews are hidden from the list and the map pins and left out of scoring and sorting, so a thinly reviewed place cannot crowd the page; clear it to bring them back, and the control shows how many are hidden
- adds an **Exclude hostels** checkbox next to Min reviews: hostels disappear from the list and the map pins, and the choice is kept for your next searches
- when you searched for one property by name, that property keeps its score pill and stays on top: sorting and the filters apply only to the "Looking for more options?" alternatives below it
- re-scores as you scroll, filter, or load more results
- lets a tool you run in the page read the results as plain data (see below); nothing changes on screen and nothing is sent anywhere

![Booking Listing Score pill on a search result](./demo/booking-score-card.jpg)

Runs on Booking.com search results pages in any language (`searchresults.html`, `searchresults.en-gb.html`, ...).

### Reading the results from the page

`window.__lbStayListings__` holds what the search page shows at the moment you read it:

- `checkin`, `checkout`, and `nights` of the search
- `listings`, in page order, one per property: `site`, `id`, `name`, `url`, `price`, `rating` (out of 10), `reviewCount`, `point` (from the map, when it is open), and `kind` (`hotel`, `entire-place`, `private-room`, or `hostel-bed`)
- `price` has the `amount`, the `currency` code, the currency as written, and a `basis`: `stay` when the amount covers all `nights`, `night` when it is per night
- `heldBack`: how many properties are left out, or listed from the map without a price, because their result may belong to a search you just changed; reload the page if it stays above 0, and any still left out are priced for other dates or guests

Anything the page does not show is `null`. Results hidden by **Min reviews** are included. Links keep only the dates and guests, and there is nothing about you or your account.

`document` gets a plain `lb-stay-listings-changed` event when the data changes. `window.__lbFilterStays__({ minReviews, minRating, lodgingKinds, maxNightly, currency })` splits the listings into `passed`, `unsure` (a limit could not be checked), and `rejected`; leave a limit out to skip it.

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

## Booking Photo Zoom

Opens any property or room photo full screen at the largest size Booking has, so you can check the details before you book.

- shows a Zoom button when you point at a photo; pressing Z does the same
- zooms with the wheel, a trackpad pinch, or the + and - keys, and pans by dragging
- double-click zooms in, and again returns to the fitted view; 0 fits the photo and 1 shows actual pixels
- has a round magnifier (L); scroll to change its power
- moves through the photos in the same gallery with the arrow keys or the side buttons
- shows the copy already on the page first, then swaps in a sharper one when it loads
- opens the full-size image in a new tab with the Open button; Esc closes the viewer

Runs on `booking.com/hotel/*`.

## Booking Filter Memory

Remembers the filters of your last Booking.com search and offers them back when a new search drops them.

- saves the filters in use as you search
- on a new search that lacks some of them, shows a small box that lists the missing filters
- **Apply** reloads the results with those filters added; **Not now** hides the box for that search in this tab
- skips a filter when the new search already has one of the same kind, such as another review score
- never changes your filters on its own

Runs on Booking.com search results pages.

## Limitations

- scores are relative to the results currently loaded on the page
- map pin scores are matched by price, so pins sharing a price show an averaged score
- prices are read when the currency comes before the amount and commas group thousands (US$1,204, € 950); in the page data a price written another way is `null`
- the page data has the price as shown, so taxes that Booking lists separately are not in it
- Exclude hostels goes by the property type Booking assigns; when the page does not give one, it goes by the word "hostel" in the name
- sorting reorders the results already loaded; results loaded later join the order on the next pass

## Storage

- `lb-sort-booking` (localStorage): the chosen sort
- `lb-sort-booking-min-reviews` (localStorage): the minimum review count filter
- `lb-sort-booking-exclude-hostels` (localStorage): whether hostels are hidden
- `lb-booking-filters` (localStorage): your last used filters and their names
- `lb-booking-filters-dismissed` (sessionStorage): searches where you chose Not now

## Related

Planning a multi-stop trip? [Roamline](https://roamline.lbyte.app) compares routes and plans dates with the people you travel with.
