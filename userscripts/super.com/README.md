# Super.com Enhancer

Makes Super.com hotel search easier to read by showing total stay prices instead of nightly rates, and adds Google, Maps, and Booking search buttons.

## What it does

- replaces the nightly price on map pins with the total stay price, or a price range when hotels at that nightly price have different totals
- bolds the total price on list cards and dims the nightly rate
- bolds the total price on hotel detail rate cards and hides the "total savings" row
- collapses the strikethrough and nightly lines on detail price cards until you hover
- adds Launcher, Google, Travel, Maps, Booking, Expedia, and TripAdvisor search buttons on hotel detail pages, using your dates and guest count

![Super.com list cards with bold total prices](./demo/super-list-totals.jpg)

![Search buttons under the hotel address on a detail page](./demo/super-detail-links.jpg)

Runs on `super.com/home/travel*` and `super.com/travel/*`. The script also marks itself as installed on the Hotel Launcher page.

## Limitations

- map pin totals depend on the map view data Super.com loads, and are matched to pins by nightly price
- the detail page search buttons appear under the address row (the one with the "View Location" control) and need that control to be on screen
