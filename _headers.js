# Cloudflare static-assets cache rules — upload this file to the ROOT of your site (next to index.html), named exactly "_headers".
# Fonts never change under the same name, so browsers may keep them for a year.
/fonts/*
  Cache-Control: public, max-age=31536000, immutable

# Your own pictures (logo, banners …): kept for a day, and refreshed quietly in the background for a week after that.
/assets/*
  Cache-Control: public, max-age=86400, stale-while-revalidate=604800

# Pages, scripts and styles are checked for changes on every visit (a quick "no change" answer when nothing is new),
# so an update you upload shows up straight away.
/*.html
  Cache-Control: public, max-age=0, must-revalidate
/*.js
  Cache-Control: public, max-age=0, must-revalidate
/*.css
  Cache-Control: public, max-age=0, must-revalidate
