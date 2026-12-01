# Algorithms and state model

## Authoritative room state

`server.js` permits one active room per socket: `plaza`, `rap1`, `rap2`, or `outdoor`. Joining checks capacity before changing membership, then sends a room snapshot. Leaving releases seats/benches, removes the player and hands host status to the next participant. This is authoritative within one Node process; multiple instances need a shared state store and Socket.IO adapter.

## Movement and interpolation

The client sends movement when position/direction changes meaningfully and sends periodic heartbeats. The server bounds coordinates, limits packet rate and rejects implausible displacement using elapsed time. Accepted positions broadcast to the current room; remote clients interpolate toward them. This does not provide full collision or anti-cheat simulation.

## Seats and benches

Seat IDs are fixed at A01–J10. `seatPosition()` derives canonical positions, a 12-unit screen-to-front-row gap, 1.2-unit seat pitch, 1.2-unit clear inter-block aisles, and 0.32-unit row elevation increments. Outdoor rows A–I use 2/6/4 blocks with 0.82-unit seats; indoor seats use 1.02-unit seats. `cinemaFloorHeight()` uses the same row pitch and elevation as the platforms. The server checks membership, ID, current owner and proximity before synchronously reserving a seat, so competing requests in this process cannot claim the same seat. It releases previous seats on reselection, standing or disconnect. Plaza bench sitting similarly validates the allow-listed bench ID, distance and occupancy. A shared transactional store is required for equivalent guarantees across server instances.

WASD movement uses the avatar's heading for forward/backward travel; A/D face and travel along the horizontal axis without introducing diagonal motion. Shift increases forward speed and Ctrl+W starts a bounded jump; jump events are relayed to other room members. First-person seated camera eye height follows the seated avatar head, uses a wider vertical field of view and is aimed along the avatar's facing direction.

## Character profiles

Appearance is a bounded object with validated colors and allow-listed face, hair, eye, outfit and accessory styles. Save validates and writes the canonical profile to `data/state.json`, then updates the player and broadcasts the same appearance to their current room. The browser profile ID is anonymous and is not account authentication or ownership proof.

## Room host, media and queue

The first room member becomes host; the next member inherits hosting when the host leaves. Cinema media, approximate playback state and a queue of up to 30 entries are server-owned. Only the host can load media, modify/reorder the queue, or advance it. YouTube IDs are validated. Web sources require HTTPS and remain subject to provider frame policy. The client uses YouTube's official IFrame Player API and seeks to the server's approximate position; buffering, autoplay rules, ads and embed restrictions prevent frame-accurate synchronization. YouTube end events advance the queue automatically; web/livestream sources use manual advance. Non-YouTube livestream providers are not integrated.

## Plaza tower and ticketing

The plaza stores independent media metadata for four tower sides. Only the plaza host can configure/remove a side. Clients project the currently visible side's playable embed as a clipped overlay on the corresponding 3D face; the 3D canvas shows its title/description. Ticket purchase currently issues a free, room-specific token valid for 60 seconds, consumed at cinema entry. This is entry authorization, not payment processing.

## Chat, actions and persistence

Chat is sanitized, length-limited, rate-limited per socket, stored as the latest 100 messages and broadcast only to the active room. The UI inserts user text with `textContent`. Emotes/actions are allow-listed and rate-limited. Live players, seats, benches, chat and playback are in memory; profile JSON survives only where the host filesystem persists. Production deployment should use authenticated accounts, database transactions, backups and a shared Socket.IO adapter.
