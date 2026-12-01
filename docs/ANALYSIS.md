# Reference video and source analysis

## User request versus reference evidence

The feature specifications supplied by the user are desired implementation requirements, not proof that the reference site already supports them. The project is an independent reconstruction; no original source code or backend was supplied. The recordings and screenshots are visual/behavior references only.

## Reference review

The two earlier recordings (about 108s and 34s) were reviewed by evenly distributed frame sampling across their full durations. The 19-second cinema clip and 9-second plaza clip were also reviewed across their durations. Sampling can miss brief actions between frames.

- The earlier plaza footage shows a blue night palette, tiled axial walkway, central screen/kiosk, benches, lamps, trees and city backdrop. The avatar walks around the central screen and ticket counter, and the camera follows/rotates.
- The earlier cinema footage shows a centered screen, dark blue tiered seats, wall lights, ceiling panels and side walls. Camera movement includes high-wide and low seat-row views. A seat map shows a dense 10×10 grid. Video, chat and room dialogs appear while the environment remains visible.
- The new cinema clip reinforces a dark blue auditorium with a stage/screen wall, center aisle, multiple upholstered seat rows and wide camera views.
- The new plaza clip shows the avatar moving/turning near the central display tower and a distinct ticket booth.
- Six new stills show multiple tower faces from different angles, a blue tiled plaza, city blocks, lamps, benches, trees and a compact ticket office.

The recordings do not establish that the displayed media is authorized for rebroadcast, or prove persistence, networking, billing, or authentication.

## Existing implementation classification before the changes

| Area | Before | Evidence / gap |
|---|---|---|
| Plaza navigation and procedural 3D | Partial | Existing Three.js plaza, movement, camera, ticket trigger and room picker; original visuals were sparse. |
| Real-time presence and movement | Functional in one process | Socket.IO room membership and movement replication existed; no multi-computer test had been completed. |
| Cinema room membership | Partial | Three room IDs and a return path existed; state lived in memory. |
| 3D theater | Partial | 10×10 chair geometry existed, but the media/control panel obscured the room and the default view was narrow. |
| Seat claiming | Partial | Server seat ownership/proximity checks existed; map and state synchronization needed improvement. |
| Chat | Partial | Room-scoped history existed; timestamp display and integration needed work. |
| YouTube | Partial | Shared playback was approximate and did not use the official IFrame Player API. |
| Host permissions | Missing | Any participant could issue shared playback commands. |
| Character customization | Partial | Limited color controls; structured styles and a live preview were missing. |
| Profile persistence | Broken/partial | JSON endpoint existed but full appearance persistence/synchronization did not. No authentication existed. |
| Local launcher | Missing | Startup required manually running a command. |
| Public deployment | Partial | A single-process server could be hosted, but no distributed state, authentication, SQL database or deployed URL existed. |

## Changes made

- Initially the player was projected over the 3D screen; current direct MP4/WebM/OGV playback is attached to the screen mesh, while YouTube and generic web embeds still use CSS3D iframes.
- Built a staged auditorium with acoustic wall details, ceiling ribs, aisle and 100 aligned seats.
- Added interactive server seat reservations, room-specific state and host controls.
- Replaced the plaza's single display with a four-face Central Media Tower; each side stores its own content and can be configured by the plaza host.
- Added a ticket kiosk interaction and free, short-lived server-issued cinema entry tickets.
- Added video, livestream and web media forms, a room-synchronized queue, reordering/removal, and queue advancement. YouTube end events advance automatically; web/livestream items use manual advance.
- Added a draggable 3D avatar preview, structured appearance options, backend profile persistence and room broadcast after save.
- Added plaza bench sitting/standing and synchronized social actions.
- Added a Windows one-click startup script and setup/deployment documentation.
- Verified core Socket.IO flows using two independent clients in one local process: tower host authorization, ticketed room entry, shared media/queue advance, avatar save, room chat and return to plaza. This is server integration coverage, not visual multi-browser testing.

## Limits

The source is an independent reconstruction, not original eParty code. It uses one Node process, keeps presence/seats/chat/media in memory, and stores anonymous profiles in a local JSON file. Public multi-instance deployment needs a shared database and Socket.IO adapter. Account authentication, commerce, moderation, monitoring and durable production operations are not included. Only YouTube uses its official playback API; other livestream providers are unsupported. Web iframes can be blocked by the source site's policy. Provider restrictions are not bypassed.

## Screen-recording follow-up fixes and verification (2026-11-20)

### Root causes addressed

- The local plaza avatar ignored the server's initial spawn coordinates, leaving it inside the central tower. Joining a room now applies the authoritative spawn position and facing.
- CSS3D screen elements sat in a separate renderer above the WebGL scene. Opaque screen meshes also used a raised render order, allowing them to paint over nearer geometry. Direct video now uses the display mesh's `VideoTexture`; the mesh uses normal depth testing. Empty screens use the mesh's own canvas texture.
- A late video-metadata callback could be discarded after a second room snapshot because it relied on an obsolete request token. The callback now checks the active video element and media key, and playback time is clamped to the file duration. End events carry a media ID so a delayed event cannot end a newly selected item.
- The cinema action rail was hidden by a later CSS rule, and too many unrelated controls were placed in the camera row. The rail is visible; the six camera controls stay together in the bottom bar.
- Live chat history was stored with media IDs, but the client displayed every livestream's messages in the current stream. The client now filters history and incoming messages to the active media ID.
- Fractional grid tracks gave seat cells slightly different widths. Fixed seat widths now keep all 120 cells equal at the checked viewport size.
- The outdoor curtain panels were behind the screen and could not cover it. Their depth now places them in front; outdoor End / Finish only moves the curtains and no longer reports an indoor lighting change.
- The app and cinema overlay were absolutely positioned over a zero-height body. Focusing controls could scroll the document and clip the UI. The app and cinema overlay now stay fixed to the viewport.

### Verified in the running app

- `npm test`: 9/9 tests pass, including shared screen-to-row spacing and live-chat media filtering.
- Browser checks confirmed the plaza avatar spawn, visible chat rail, two-session cinema chat, different-room chat isolation, image attachment delivery to the second session, emoji rendering, equal 120-seat cells, camera preset controls, and outdoor curtain close/open behavior.
- A CORS-enabled MP4 was visibly rendered on the 3D screen mesh in Indoor Cinema 2 and Outdoor Cinema. Direct media on Indoor Cinema 1 was not separately exercised in the browser.
- Direct video updates do not create a CSS3D screen overlay. YouTube and generic embedded pages still require CSS3D iframes.
- Browser console showed no errors during the final layout, chat and direct-video checks.

### Requirement classification

| Status | Requirements |
|---|---|
| Implemented and tested | Shared 8-unit screen gap in the existing layout tests; equal seat-map dimensions and A–C color; cinema chat room isolation and two-session delivery; image sharing; emoji; bottom control placement; outdoor curtain close/open; direct mesh video in Cinema 2 and Outdoor Cinema. |
| Implemented, not fully tested | Direct mesh playback in Cinema 1; Row J double-seat appearance; every camera collision angle while seated/standing; actual livestream delivery and cross-stream UI history; audible volume/mute behavior; plaza tower stability under every camera angle; detailed CPU/GPU/frame-time and memory comparisons. |
| Not implemented | Applying YouTube or arbitrary third-party iframe pixels to a WebGL texture. Browser cross-origin restrictions prevent reading those iframe pixels; those sources remain CSS3D overlays, so the prompt's all-source, no-overlay requirement is not met. |

## Outdoor movement, media, screen, and curtain follow-up (2026-11-20)

### Changes made

- Outdoor soil now has an earth-brown repeat texture, low-amplitude height variation and surrounding conifers. Added two symmetrical speaker cabinets beside the screen.
- Outdoor string bulbs use visible red, green, and blue emissive colors with matching colored point lights.
- Indoor screens were enlarged to 20.4 × 11.45 units and raised; curtains now cover the full width and extend from the floor to above the screen, meeting with a small overlap at the center.
- Outdoor screen was enlarged to 17.2 × 9.7 units and raised. Added one vertically descending, pleated roller curtain whose fabric starts rolled at the header and is damped down/up with the shared finish state.
- Cinema media is now configured in a stopped state and requires the explicit Play action. Pausing generic web embeds removes the iframe to end that playback. Direct video playback errors surface on the screen. App state clears stale media references when the server clears playback.
- Closing either indoor or outdoor curtains clears the active media and broadcasts a stopped empty state to the room. The server rejects new playback/configuration while curtains are closed. Opening does not restore the old URL; a newly configured source and explicit Play are required. Tower broadcast server state remains start/stop/restart capable.

### Movement and interaction verification

The existing Outdoor Cinema controller, seat-map route, E proximity interaction, Q stand interaction, and server reservation checks already shared the same movement code as indoor rooms. The server smoke test confirms the outdoor coordinate corridor can be traversed to A01, reserved, and released, and the accepted map route ends within the server's seat reservation radius. The specific reported keyboard regression was not reproduced through a live browser because the browser window was intercepted by the Codex UI during this pass; key focus, E/Q keypress, camera switching, and the actual seated animation are not visually certified.

### Verification

- `node --check` passed for `scene3d.js`, `app.js`, and `server.js`; `git diff --check` passed.
- `npm test`: 10/10 passed.
- Local Socket.IO smoke: traversed the outdoor route and reserved A01; released the seat; configured a direct URL, started it, closed curtains and verified playback was stopped/cleared; verified start while closed is rejected, opening does not resume the old media, and a new configuration plus explicit start succeeds; configured, started, stopped and removed the Plaza tower content. This validates server-side state, not decoded browser video frames.
- Direct browser playback, camera movement, E/Q interaction, curtains fully covering the screen in motion, Outdoor roller deployment, soil/trees/speakers and RGB light appearance were not visually rechecked. Cross-browser and second-client display of tower video also remain unverified. Direct-video WebGL textures still require the source host to permit CORS; third-party YouTube/web content remains subject to browser embedding policy.

## Cinema redesign and plaza broadcast follow-up (2026-11-20)

### Vibration root cause addressed

The camera collision check sampled only every 75 ms and then used the current camera distance to decide where to place the camera, while the follow loop continued easing toward the unrestricted requested distance. Near seat geometry that let the camera alternately approach and clip back out as the next ray sample arrived. Seat-state snapshots could also reapply the same seat position repeatedly. The collision probes now check the requested path, exclude the player's own seat, maintain a safe distance limit between probes and ease toward that limit; redundant same-seat snapshots no longer reposition the avatar. The screen mesh transform is fixed after construction. These are code-level fixes to the identified feedback paths; repeated visual sit/stand and angle sweeps have not been completed in a live browser, so complete elimination is not yet visually certified.

### Changes made

- Both indoor rooms now end shortly after Row J, use brighter side and ceiling fixtures, and smoothly transition their light colors and intensity to warm tones while the curtains close. Curtain panels now use a pleated, curved fabric mesh and move across the screen.
- Outdoor Cinema now uses a plank deck, blue-cushioned wooden seats, small tables in Rows A–I gaps and in front of Row J pairs, surrounding terrain, timber railings, warm festoon lights, and an elevated screen with a timber support frame. Indoor curtains and side-wall light rows are not built in this scene.
- Outdoor seat coordinates leave table-width gaps in Rows A–I while preserving six paired units in Row J.
- The plaza tower dialog now has per-face Start/Stop controls and status. Host commands are validated by the server and broadcast as shared room state. Direct MP4/WebM/OGV media uses a VideoTexture on the existing tower display mesh and synchronizes its start time. YouTube and generic web pages still use CSS3D iframes due browser cross-origin restrictions; YouTube URLs include the shared elapsed start time. Load errors are surfaced in the UI.

### Verification

- `node --check` passed for the modified client and server JavaScript files; `git diff --check` passed.
- `npm test`: 10/10 tests passed, including the outdoor table-gap and paired Row J coordinate test.
- A Socket.IO smoke test against the running server joined the Plaza, configured a valid MP4 URL on the north face, started broadcast, stopped it, and removed the test media. All steps were acknowledged successfully. This verifies server state/host controls, not decoded video playback in a real browser or a second device.
- The local browser could not be kept on the project page for a fresh final visual pass. Consequently, camera vibration acceptance criteria across all rooms, curtain/light appearance, detailed outdoor proportions, browser playback error cases, and two-browser synchronization remain visually unverified.

## Layout and controller correction pass (2026-11-20)

### Implemented

- The shared seating grid now uses a 12-unit front-row screen gap, 0.32-unit row height increments, aligned seat/platform/floor elevations, and 1.2-unit clear aisles between the 2/6/4 blocks. Indoor and outdoor seat footprints are accounted for separately.
- Indoor room floors, walls, stepped platforms and rear landing were widened/deepened together. The rear landing meets the Row J platform elevation. Side slopes reach the wall edges and have continuous sloped handrails with supports.
- Aisles have low profile floor lights, and each stair riser has subtle white LEDs.
- Both indoor screens were lowered and resized for the larger screen-to-front-row distance. The seated first-person camera uses the avatar's eye height, facing direction and a 76-degree vertical field of view. A geometry-based framing test checks the front screen edges.
- Outdoor seat positions in A–I now use 2/6/4 blocks and equal clear aisle widths. Tables are omitted from the two block aisles; deck bounds and the rear landing were extended to support the elevated Row J.
- Outdoor curtain fabric now sits in front of the screen. CSS3D media layers follow curtain animation progress so iframe content stays hidden until curtains are open.
- A/D move horizontally while facing their direction; W/S use facing-relative forward/backward movement. Shift+W runs, Ctrl+W jumps, and jump animation events are relayed to other room members. Plaza arrivals face away from the default follow camera.
- Cinema spawn points and movement bounds were adjusted with the seating depth so newly joined players arrive behind Row A in the aisle.

### Verification and limits

- `npm test`: 13/13 pass, including revised seat coordinates, aisle clear widths, stepped floor heights, and first-person screen framing geometry.
- `node --check` passed for `scene3d.js`, `shared.js`, `app.js` and `server.js`; `git diff --check` passed.
- The app server reports that it starts, but the browser preview timed out for both `localhost:3000` and `localhost:3001`; direct loopback requests were denied in the sandbox and timed out outside it. The existing Edge window was minimized and could not be restored through the available UI controls. Thus the three theater scenes, keyboard input, sitting/standing poses, curtain motion, iframe layering and seated camera view have not been visually exercised in this pass. The geometry and control changes are implemented but do not have a live-browser acceptance result.
