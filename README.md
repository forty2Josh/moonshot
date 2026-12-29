# Moonshot

Fly from Earth orbit to the Moon, or to any other planet, from where they really are on the date you pick.

Serve this folder and open it in a browser:

    python3 -m http.server 8138 --bind 127.0.0.1

Then go to http://localhost:8138. No build step, no dependencies. `npm test` runs the checks; `npm run fly` flies the Moon mission in the terminal.

## What is real

- **The Moon:** its position comes from the lunar theory in Meeus. The path is a free return: with no engine at all, the ship swings round the Moon and comes home.
- **The planets:** positions come from JPL's approximate elements. About 4,000 launch dates and flight times are tried, each solved as Lambert's problem.
- **Arrival:** entries are flown step by step through each planet's air, with braking, lift, heating and g-force. Landings are steered by guidance laws, not scripted.
- **Rocket sizes:** the rocket equation with staging, for chemical, nuclear thermal and fusion engines.

## What is simplified

- The Moon flight happens in one plane. Burns are instant, except landings.
- Planet trips join three separate two-body paths: leaving Earth, round the Sun, arriving. There are no flybys, which hurts Mercury most.
- Entries follow the equator, in the direction the planet turns.
- Atmospheres, vehicle masses and heat-shield sizes are round, plausible figures, not designs.
- Heating covers hot gas flowing past the ship, not the light it gives off. At Jupiter that leaves out most of it.
- The ground is invented. So are the clouds.
- JPL fitted the orbit elements to 1800-2050. Later arrivals are less exact.
- The crew travels in stasis, which does not exist. Every planet trip is one way.

## The planets, in short

| | Verdict |
|---|---|
| Mercury | Possible, but absurdly heavy: there is no air to brake against |
| Venus | Landing is easy. Staying needs a cooler nobody has built |
| Mars | Yes, by scaling up things that already work |
| Jupiter | Not with anything we have |
| Saturn, Uranus, Neptune | No ground, but a hot-gas balloon could float there |

The numbers and sources are on each planet's flight plan, under "Could we really do this?".
