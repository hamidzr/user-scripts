# GitHub Userscripts

Two userscripts for GitHub pull requests: one puts failing status checks first, the other shows additions and deletions next to each pull request in lists.

## GitHub Status Checks

Reorders pull request status checks so failures and in-progress items appear first.

- order: failed, in progress, unknown, pending, skipped, completed, then passed
- runs on pull request pages and waits for more than five checks to load before the first reorder
- re-checks the order every 3 seconds, so checks that change state move into place

![GitHub Status Checks screenshot](./demo/raw-btn.png)

## GitHub PullRequests Plus

Adds per-pull-request additions and deletions next to links in pull request lists.

- shows `+additions -deletions` after each pull request link in the list view
- makes one small request per listed pull request and reuses the answer for five minutes
- covers lists opened from the Pull requests tab, filters, or paging without a page load
- loads on every github.com page so it is there when you click through, and acts only on repository pull request lists

![GitHub PullRequests Plus screenshot](./demo/added-diffs.png)
