# Changelog

## 1.52.0 (DiniPanel)

- **ControlRoom page**: server (Proxmox VE integration), Home Assistant with updates, disk space and SSD wear where a sensor tells it, UniFi gear, Zigbee2MQTT and the state of the automatic backups.
- **Zigbee network on the floor plan** (ControlRoom page): measured by Zigbee2MQTT on a tap. Shows which device hangs on which and where the link is weak, on the robot vacuum's map, a picture of your own or plain rooms. Devices can be dragged to their place in edit mode.
- **Greeting on Home**: the day in whole sentences (windows, lights, appointments, waste, robot, weather). Names, whose calendar it is and what is said are set with the pencil in edit mode.
- **Motion chip**: in how many rooms someone is right now; a tap lists them (taken over from HausPanel 1.42).
- **Holiday mode and "forgotten on leaving"** (*Urlaub* chip): Home Assistant switches chosen lamps at random in the evening while nobody is home, and sends a push when everybody has left and a window is open or something is still on. Both work with the tablet off and need no automation.
- **Own cards** on Light, Climate, Shades, Music, Media, Security, Cameras, Energy, Planner and ControlRoom, above or below the page's own content.
- **Robot vacuum page can be edited**: every box can be moved, put in the other column or full width, hidden, renamed, given a height and other rows; boxes of your own can be added.
- **Robot vacuum care**: hours left, a warning at 10 % and a reset button for every part, German names, and tanks, dust bag and detergent in one line.

## 1.51.0 (DiniPanel)

- **Alarm countdown**: the full-screen countdown counts 120 s in Away mode (30 s at night), matching the longer entry delay.

## 1.50.0 (DiniPanel)

- **Vacuum parts are no doors**: binary sensors of a vacuum's device (brush cover, bin lid ...) no longer count as doors or windows in the security list, the warnings or the alarm card.

## 1.49.0 (DiniPanel)

- **Alarm system in the sidebar**: a large card under the calendar shows the alarm's state in colour, the front door's last change, and big buttons for Disarmed / Night / Away (with the code pad when the alarm has a code). Can be switched off in Settings → Layout → Sidebar.
- **Full-screen alarm**: while the alarm counts down or goes off, the whole panel turns orange or red with a countdown and a code pad (or one big "It's me" button without a code).

## 1.48.0 (DiniPanel)

- **Ventilate hint**: the humidity sensor of a weather service (OpenWeatherMap ...) no longer asks the room it sits in to be aired.

## 1.47.0 (DiniPanel)

- **Rooms**: the temperature and humidity sensors of a weather service (OpenWeatherMap, Met.no ...) are no longer taken as the air of the room their device sits in. That stops a "ventilate" hint at 85 % outside humidity and an outside temperature on a control room.

## 1.46.0 (DiniPanel)

- **Own cards**: a size dialog (edit mode, the resize button on a card) replaces the width button. Width in 1 to 4 columns or the whole row, height free with a slider (or automatic). Cards made before keep their width.

## 1.45.0 (DiniPanel)

- **Own pages**: the calendar symbols (the one of the Planner tab among them) can now be picked as a page symbol.

## 1.44.0 (DiniPanel)

- **Bottom bar and now-playing strip**: on a wide screen both sit in the middle of the panel, on a tablet on the same line in the middle of the page beside the sidebar. Before, the strip and the bar were off to either side of each other.
- **Now-playing strip**: it no longer cuts the page off at the bottom edge. A page that fits ends above the strip, a page that scrolls keeps room to scroll past it.

## 1.43.0 (DiniPanel)

- **Climate page**: a tap on a room card opens the history of every temperature and humidity sensor in that room, for 24 hours or 7 days.

## 1.42.0 (DiniPanel)

First DiniPanel release with its own numbering: from here on every update gets the next number (1.43, 1.44, ...) and a GitHub release, so HACS shows a version instead of a commit.

- **Pages**: Lights, Climate, Shades (only for real shades), Cameras, Planner, Robot vacuum and Music as bottom-bar pages, blue glass look, own Lovelace cards as tiles, dashboard links.
- **Robot vacuum**: map card picker, room tiles with "last cleaned" and estimated time, saved room combinations.
- **Music**: Spotify playlists, favourites, target chips (incl. Alexa groups), wake-up of an idle Spotify session, mini player above the dock.
- **Climate**: room cards with a 24 h temperature curve, set point line and badges.
- **Fixes**: bottom-bar tabs can be dragged again; the Climate page opens again; a Versatile Thermostat's helper sensors (Regulated, EMA) are no longer picked as a room's temperature.

## 1.41.0

- **Light popup** (*Light chip*): three small numbers on top instead of the big ring, the filter and *All off* in one bar, and every room with its lamps as chips: a tap switches a lamp, holding it opens its details, a tap on the room's name shows its lamps with a dimmer each. Two columns where there is room.
- **iPhone Duo**: a popup page with little in it, like the light popup with one lamp on, keeps the header of a window instead of a tall one with a gap above its title.
- **Robot vacuum popup**: suction power and its chips show Home Assistant's name for each level, like Max plus, instead of the raw value.
- **Climate chip and card**: the temperature span leaves outdoor rooms and the outside sensor out, like the climate popup.
- **Info for a bug report** (*Settings → System*): pasted from an iPhone it stays plain text instead of turning into a link.
- **Phone layout and MobilePanel**: the calendar and reminders buttons show in the header too, like on the tablet, and follow the same switches (*Settings → Home → Header*).
- **Notices** (*Settings → Home → Notices*): a helper can be shown only, without the tick to clear it, and then uses its own icon from Home Assistant.
- **Energy page**: the live row at the top shows the battery too, with its power and charge level, next to house, grid and solar.
- **Modes** (*Settings → Home → Status chips*): date and time helpers can be modes too, and helpers can sit under a mode, folded away until that mode is on or you open them.
- **Calendar**: a week view next to the month, switched with the chips at the top and kept per screen.
- **Calendar**: add an event on the chosen day with the plus button, and edit or delete one where the calendar allows it in Home Assistant.
- **Light popups**: weather, energy, solar, heat pump, wallbox, car, pool, robot vacuum, Christmas and the baby monitor follow light mode too, with line colours a little stronger so they read on white.

## 1.40.0

- **Coming up in the sidebar** (*Settings → Layout & tiles → Sidebar*): events can go up to all, reminders get the same choice, and a tap on a reminder opens the reminders instead of the calendar.
- **Robot vacuum popup**: Dreame and Ecovacs robots get their cleaning mode and water amount as chips too, so vacuum only or vacuum and mop is one tap.
- **3D printer popup**: OctoPrint, through its Home Assistant plugin over MQTT or the OctoPrint integration, shows nozzle, time left and file, its state in your language, and pause, resume and cancel work with a second tap.
- **Light popups** (*Settings → Look → Mode*): in light mode the settings and most popups turn light too. Camera, the big player, the night view and the screensaver stay dark, and so do weather, energy, heat pump, wallbox, car, pool, robot vacuum, Christmas and the baby monitor for now.
- **Page icons** (*Settings → Navigation*): more icons for your own pages, like a robot vacuum, a mower and a weather station.
- **Long room names** (*Two lines*): in a card too narrow for more than a few letters a long name is cut with … again, instead of being split letter by letter (1.39.0).
- **MobilePanel on bigger screens** (*Settings → Layout & tiles → Layout*): the MobilePanel can pick a layout per screen now. With Tiles or Panel it shows the phone view while the screen is small and the chosen layout once it is big, so a foldable phone switches when you open it.
- **Last movements and visitors**: pictures and clips from Frigate now load signed in, so they also work when the unauthenticated notification proxy is switched off in the Frigate integration. A clip of a car that is still parked is its first two minutes.

## 1.39.0

- **Christmas popup**: lights whose room only comes from their device are sorted into Inside or Outside like the others instead of landing under Other.
- **Start page switch** (*Settings → System*): on the MobilePanel it saves the new /mobilepanel address, so the empty entry in Home Assistant's sidebar no longer comes back.
- **Robot vacuum popup**: area and time of the last clean show up in any Home Assistant language, read through the integration's own keys instead of English entity names (Roborock, Ecovacs), and the time follows the sensor's unit.
- **Fahrenheit**: room temperatures, the climate card and chip, the climate overview and the thermostat show again in homes set to °F. A check meant to drop odd readings only knew Celsius.
- **Pool card** (*Settings → Rooms & devices → Pool*): picking a sensor by hand opens a search with the pool's own entities on top and only sensors that fit, instead of a list of every entity.
- **Car popup**: NissanConnect cars get horn and flash lights buttons and today's and this month's distance, and any car can get a fuel sensor and a picture of its own by hand (*Settings → Rooms & devices → Cars*).
- **Long room names** (*Settings → Rooms → Long room names → Two lines*): a single word too long for the line now breaks onto the second line instead of being cut after its first letters.
- **Toyota cars** (Toyota EU community integration): the car popup finds them in any language, with charge level, fuel, range, mileage, charging, doors and the distance driven today and this month.
- **Panel layout**: on the Rooms tab the sidebar leaves out its room list, since the rooms are on the page already.
- **Settings**: long lists fold back in with a tap on their header.
- **Rooms tab**: in edit mode it stays the overview, and the rooms can be dragged into order right there; a tap opens a room's page to arrange it.
- **Room popup**: no longer stops updating when a device in the room has vanished from Home Assistant.
- **On now**: shows the room first and the device's name below, so lights that are all just called Light can be told apart; a name that already contains the room stays as it is.
- **Time zone**: the clock and all times follow the time zone setting in your Home Assistant profile, so *Use server time zone* shows the home's time on a screen set to another zone.
- **Clock in the header** (*Settings → Home → Header*): can be switched off, for small screens. The tab bar at the bottom goes away when Home is the only tab left.
- **Security page** (*Settings → Security*): the summary at the top can show always, only while something is open, or never, so the cameras get the room.
- **Room popup → Customise**: device names are no longer cut short; the buttons for each device sit on a line of their own below the name.
- **Home Connect Direct** (homeconnect_ws): washing machines, dryers and dishwashers from this local integration show up with state, program, time left and progress.
- **Waste chip**: a pickup from a sensor and the calendar that is the same kind of bin shows once, and with three or more pickups on a day the chip shows the day and how many, the list stays in the popup.
- **Actions when leaving** (*Leaving home → More devices*): pick scripts, scenes and robot vacuums too. Each gets its own tick in the window and runs only with *Do it all*, like starting the vacuum when everyone is out.
- **Light groups in the room popup**: a group helper you added to a room shows at the top of its lights, to switch them all at once, next to the single lamps; the counts stay the same.
- **Roborock** (*robot vacuum popup*): mop intensity and, where the robot has them, mop mode and cleaning mode can be picked as chips.
- **Room rows** (*Settings → This screen → Tile size*): set how many rows of room cards fill the screen on the Rooms tab, so a floor with its pictures can fill one screen.
- **Camera clips without Frigate** (*Settings → Security → Cameras*): the last movements can come from a camera's own recordings in Home Assistant's media browser, like Tapo or Reolink clips on the SD card, with their thumbnail, played on a tap.
- **Panel layout**: the sidebar runs the full height of the screen, with the header, the page and the tab bar beside it, and the page's title sits in the header.
- **Header** (*Settings → Home → Header*): the calendar and the reminders buttons can be switched off one by one.
- **Since when** (*room popup, light overview*): the lists of lamps and switches show how long each has been on or off, like windows and locks already did.
- **Media chip** (*Home*): shows what is playing and where; a tap lists every player by room, with a choice between only the ones playing and all.
- **First day of the week**: the calendar shows the week the way Home Assistant's setting means it, also when it is left at the language's default, so weeks start on Sunday in the US.
- **Fuel chip**: shows by itself once Tankerkönig is set up, instead of having to be found in edit mode.
- **Škoda cars** (skoda): the car popup finds them in any language, with charge level, combined and electric range, plug, charging, doors and locks, mileage and place. The "worth a look" list in the settings knows the integration too.

## 1.38.0

- **Who is there, or what**: the badge on a room card always showed a person. A camera that tells a person from a car from an animal now says which - a car in the driveway shows a car, in a quieter colour, and the room popup says so too. Only a camera can tell; an ordinary presence sensor still means a person.
- **Which sensors speak for a room**: in the room's own *Customise* window, one row per camera. Switch one off and the room stops listening to it. Where three cameras watch the same gate, one of them can speak for the room and the other two keep to themselves.
- **The room's cameras in its window**: a room with cameras shows them under the ring, small and live, and a tap opens one full screen. The stream runs while the window is open and stops when it closes. Which cameras show is picked in the same place.
- **The settings lost what you can point at**: the switches for the cards on Home and for the tabs at the bottom are gone, and so are the twelve switches for the status chips. All of that is taken off where it sits, with the pencil, and the eye beside it brings it back - which is what the status chips always did. The settings keep what a chip can be asked beyond being there at all.
- **Fewer rows, better placed**: *Who may change things here* moved to *Access*, where the other rules about that already were; the two lists of suggestions moved off the Home page to the end of *System*. All together the settings are a sixth shorter and ten switches lighter.
- **iPhone Duo**: the Rooms screen uses the band beside the side status bar - a chip per floor that jumps to it and marks the one you are looking at, and, whenever something is lit, how many rooms and a tap to switch them off. What the band shows can be changed in *Settings -> Screen & effects*.
- A hidden summary card was listed as `card:security` in the window that brings hidden things back; it now says what it is called. Bringing something back shows at once instead of at the next update.

## 1.37.0

- **Settings** are a list of areas now, the way a phone's own settings are: tap an area and its page opens, with a way back at the top. On anything wider the list stays at the side. Every page starts folded, so a long one is a handful of headings instead of a wall of switches.
- **Search in the settings**: the field at the top of the list looks through every setting there is, its name and its explanation, and says on which page each hit sits. A tap opens that page, unfolds the block the setting lives in and lights the row for a moment.
- **The areas are grouped** by what you are trying to change: this screen, this dashboard, content and devices (calendars, weather, and what HausPanel should leave alone), and the system. Calendars and hiding used to sit with the pages and in a drawer called "hiding and system", where nobody looked for them.
- **On now** (*Settings → Home*) can be switched off now, not only counted. Off, the favourites move up into its place.
- **Cameras**: a picture that froze is started over by itself instead of standing still until someone reloads the page - on a wall tablet, where nobody does, that was most of the time. One bad moment no longer keeps a camera on the slow fallback for good, and a stream is given a second try before the panel falls back at all. In the night view the last still stands behind the live picture while a stream starts, and a camera whose token has not arrived yet is no longer a black rectangle.
- **iPhone Duo**: the band the side status bar reserves is used instead of standing empty. The security state, the energy screen's day-week-month buttons and the rooms' view switcher move up into it, so what follows starts a row higher; the name of a screen sits in the top bar; and cameras show two per row. The gate's door, the shades' sun and the security ring sit next to the status bar at a size that fits them.
- **Popups** cannot be pulled sideways any more. Nothing in them is ever wider than the screen, so that pull never meant anything - it was the browser's rubber band, and a stray thumb found it easily.
- **Loading is a lot quicker**: the panel arrives as one file instead of 87, and Home Assistant hands it out ready-compressed. Reached through a proxy that compresses anyway this changes little; reached directly - over a VPN, say - it is about 400 KB instead of 1.8 MB.

## 1.36.0

- **iPhone Duo**: when the status bar sits on the side, the header buttons move next to it and the page starts below it, so nothing hides under it. Popups keep clear of the notch and the home bar on every iPhone.
- **iPhone Duo popups**: each popup has a fixed place with the side status bar. Device popups like a light, the thermostat, music, energy or a washing machine stay a window below it, laid out to fit: the light's power button next to its state, the album cover beside the title, energy with its numbers beside the flow and its buttons in the head, the washing machine in two columns. The room, the overviews, security, good night, Christmas and the weather become a full page with the title next to the status bar and their ring or picture up there too; security gets a ring with the closed doors and windows.
- **Favourites**: the grid always has an even number of columns, so no empty column is left on the right on wider phones.
- **Two-column popups** (*Settings → This screen*): a popup that would otherwise scroll puts its details side by side, like the room tiles, the rows of the overviews or the weather days. Automatic turns it on only with the status bar on the side, like on the iPhone Duo; it can be switched on or off for each screen.
- **Rooms tab on phones**: a phone that shares its panel with a tablet no longer squeezes the room rows into two columns, and room pictures (*Settings → Rooms & devices → Room pictures*) show on phones too.
- **Integrations worth adding** (*Settings → Worth a look*): the groups start folded; a tap opens one.
- **Room cards**: presence, shades and temperature no longer run over the edge of a narrow card; the word next to the shades icon goes first, the temperature always stays.
- **Edit button and tab bar**: follow the chosen background instead of always the plum one.
- **Sidebar width** (*Settings → This screen → Sidebar panel*): pick how wide the Panel layout's sidebar is on this screen.
- **Panel layout**: the handle that folds the sidebar away is fully visible on a tablet, and the sidebar no longer has to be pushed aside to reach it.
- **After a restart of Home Assistant**: an open HausPanel comes back by itself. Home Assistant sends the page to its own overview while HausPanel is still loading; once HausPanel is there again, the page goes back to it, or reloads once if it stays empty.
- **Car tile**: the bar shows the same level as the text, the tank for a car without a drive battery, instead of the 12 V battery.
- **Doors in the room popup**: door contacts of a room show at the top of the room popup and the room page, next to the windows, closed or how many are open.
- **Sensor groups**: a group of door or window sensors, like the aggregates of Magic Areas, no longer shows next to its own sensors in the security popup, and a door sensor never opens a shutter on the same device.
- **Appliances chip** (*Settings → Home → Status chips*): machines hidden in HausPanel or Home Assistant no longer count, so a dishwasher seen through both Home Connect and WashData shows once when you hide one of them, and the chip can stay on Home all the time.
- **Home blocks** (*Settings → Home*): put the status chips, scenes, notices and rooms on Home in your own order, or hide one of them.
- **Meal plan card** (*edit mode → Home or a page*): with Home Assistant's Mealie integration, a card shows the meals of the coming week, day by day.
- **Screensaver at night** (*Settings → This screen → Screensaver*): Darker at night can follow sunset, a time or a switch in Home Assistant, like the night view, and can show plain black instead of the clock.
- **smart cars** (smarthashtag): the car and wallbox popups find them, with charge level, charge target, charging, plug and range.
- **Nissan cars** (NissanConnect): the car popup finds them in any language, with location, range, mileage, lock and last update, and battery and charging for electric ones. A petrol car without a fuel gauge shows its range in the ring.
- **Thermostats without a target temperature**: the thermostat popup no longer offers plus and minus when the entity can't take a target, like the leaving water of a Daikin Altherma with Onecta 6, and shows the device's temperature offset with plus and minus instead.
- **Robot vacuum popup**: pick rooms right in the popup and clean just those, for robots whose segments are mapped to areas in Home Assistant.
- **Pool card** (*Settings → Rooms & devices*): pick the sensors, pump, heater and light of a pool by hand, ORP sensors are found too, and a pool heater shows as a thermostat that opens the thermostat popup.
- **Doors, gates and locks** (*Settings → Security*): the list folds in like the other long lists, with a summary at the top.
- **Christmas popup**: each light shows its room below its name instead of on or off, and a light without an icon of its own gets the string lights icon instead of one guessed from its name, like a window.
- **Samsung appliances** (LocalThings): washing machines, dryers and dishwashers show up with state, program, time left, finish time, progress and door.
- **Better Thermostat**: the valves behind a Better Thermostat no longer show up and count as thermostats of their own, so the Climate chip counts each room once.
- **Climate card** (*Home*): shows how many thermostats heat and in which rooms, like the Climate chip, instead of a single thermostat.

## 1.35.1

- **Ask before switching**: also asks in the device popup and in the room popup, not only on the tile's icon.
- **Tilted windows**: in the security popup a tilted window shows in yellow, like in the room popup, instead of red.
- **Room pictures**: no thin strip of the picture's other edge shows along the card's border any more.
- **Panel layout**: with the tabs in the sidebar, the sidebar and the page reach down to the bottom of the screen instead of leaving room for the tab bar that is no longer there.
- **Separators**: take no more room than a heading, so the space around them matches the scenes heading.
- **Cars without a drive battery**: the car popup's ring shows the fuel level instead of an empty battery.
- **Air heads-up**: sensors hidden under *Settings → Hiding*, like one outside, no longer trigger it.

## 1.35.0

- **Popups**: in Lite mode, parts of a popup underneath, like the window bars of the shades overview, no longer show through the popup on top or take its taps. The shades overview says open and closed with the same words as the single shade.
- **Printer socket**: with Home Assistant 2026.12, which splits a power strip like the Eve Energy Strip into one device per outlet, the printer popup finds its outlet again and takes the power from the strip.
- **Panel layout**: the button that brings a folded sidebar back sits on the left now, so the edit and settings buttons no longer cover it on a tablet in landscape.
- **MobilePanel address**: if the old /iphonepanel address is your default dashboard, opening it switches the default to /mobilepanel, so the empty entry in Home Assistant's sidebar goes away.
- **Separators**: tiles stay below their separator; the grid no longer fills a gap above it with tiles from the next section.
- **Tilted windows**: the security popup shows a tilted window as tilted and counts it apart from open ones, and the room page shows open and tilted windows in its header.
- **Scenes on Home**: no longer indented in a window or on a tablet in landscape.
- **On now** (*Settings → Home*): pick how many entries it shows, 6, 10 or all.
- **Air heads-up** (*Settings → Home → Notices*): set your own limits for CO2, humidity and PM2.5; the room header's warning colours follow them.
- **Heat pump popup**: a gas boiler, like a Viessmann Vitodens, is no longer taken for a heat pump.
- **Camera zoom** (*camera popup and full screen*): pinch to zoom into the picture, drag to move around and double-tap to go back; on a computer the mouse wheel zooms.
- **Several grid meters** (*Settings → Rooms & devices → Energy*): meters without a name in Home Assistant's energy settings take their sensor's name, and they can be added up into one, like the three phases of a Shelly 3EM. The energy popup counts today's grid use from all of them.
- **Travel time** (*Settings → Home → Header*): pick a Waze or Google travel time sensor for a person, and while they are away the person popup shows how long the way home takes.
- **Status chips** (*Settings → Home → Status chips*): each chip's options sit right below its switch and show while it is on.
- **Settings**: calendars, reminder lists and the lists under *Hiding* fold in like the other long lists, with a summary and the picked ones on top.
- **Energy page**: the day view shows the live energy flow from the popup at the top, and the solar forecast as a dashed line when Home Assistant's energy settings have one.

## 1.34.0

- **MobilePanel address**: the MobilePanel now lives at /mobilepanel. The old /iphonepanel address keeps working and forwards there, and all settings stay as they are.
- **Panel layout**: a handle on the sidebar folds it away and back, and each screen remembers it.
- **Settings**: long pick lists, like cameras, speakers or fuel stations, fold in with a summary such as 4 of 6 on, the picked ones on top.
- **Ask before switching** (*edit mode → tile*): a switch, light or button can be set to need a second tap, like the socket of a PC. Room, floor and all-lights buttons leave it alone.
- **Remote control**: Fire TV and other Android devices through the Android Debug Bridge integration get the remote in the player popup.
- **Room header**: a room with shades gets up and down buttons for all of them, like the floor header.
- **Room popup**: devices with a power meter only and appliances like a dishwasher follow the order you dragged them into.
- **Notices** (*Settings → Home → Notices*): the search also finds entities hidden in Home Assistant, like a hidden NINA warning sensor.
- **Light mode**: the tab bar at the bottom of the MobilePanel turns light too.
- **Group light buttons**: switching on and off again within a few seconds no longer turns the lights back on; the second try only follows the latest command.
- **Room popup**: a locked lock can be tapped again; it showed greyed out and did nothing.
- **Columns** (*Settings → This screen → Tile size*): the Rooms tab gets its own column count for the room cards, next to Home and inside a room.
- **To-do and Today cards** (*Favourites and own pages*): sizes with three and four rows, long entries wrap onto a second line, and a wide card splits its list into two columns.
- **Integrations worth adding** (*Settings → Worth a look*): the groups fold in and out, and integrations you put aside can be brought back from a line at the bottom.
- **Waste chip** (*Settings → Home → Status chips*): can stay on Home all the time and show the next pickup; it only stands out from the day before.
- **Room pictures**: with the light on, a card with a picture no longer gets a bright edge; the bright picture, the icon and the dots show the light is on.
- **Thermostat popup**: shows the same humidity as the room popup, the room's humidity sensor first and the thermostat's own value only when the room has none.
- **Own background picture** (*Settings → Look → Background*): upload a picture of your own as the background, with a shade over it so everything stays readable.
- **Air in the room header**: the room page and the room popup show CO2 and PM2.5 next to temperature and humidity when the room has such a sensor, in a warning colour when the air gets bad.
- **Fuel chip** (*Settings → Home → Status chips*): pick more than one fuel, like Diesel and Super E5. The chip shows the cheapest price of each, and the popup highlights all of them.
- **Popups**: the veil behind popups and the popups themselves follow the chosen background instead of always the plum one.
- **Appliances chip** (*Settings → Home → Status chips*): shows on Home while a washing machine, dishwasher or dryer runs or is done and waits to be emptied, and a tap lists them with their state.
- **Tap switches** (*edit mode → tile*): lights, switches, covers, valves and players can be set to switch with a tap on the whole tile; holding still opens the details.
- **Gas in the energy chart** (*energy page*): gas gets its own row of bars below the chart, on its own scale and in the meter's unit, following the day, week, month and year view.

## 1.33.0

- **Tilted windows**: a window sensor that reports closed, tilted and open, like a Zigbee or Homematic one, shows tilted as a state of its own, counted apart from open windows in security and when leaving home. Airing and the window and heating notice still count tilted as open.
- **Waste chip** (*Settings → Home → Status chips*): an optional edge, red on the day and orange the day before, and a slow blink if you like.
- **Waste chip** (*Settings → Home → Status chips*): set a time after which today's pickup is done, and the chip moves on to tomorrow's.
- **Photos in the screensaver**: after a popup, the photos change at the set pace again instead of one staying for minutes.
- **Photo pairs** (*screensaver*): with random order, a photo finds a partner of the same shape much more often, not only among the next few photos.

## 1.32.0

- **Power per room** (*room popup → Customise → Power*): with a meter that has several channels on one device, today's use now comes from the same channel as the power, and the energy sensor can be picked by hand.
- **Reolink doorbells**: the visitor sensor of a Reolink doorbell now counts as a doorbell, so the doorbell setting shows up and the camera opens when someone rings.
- **Home**: rooms hidden in the room list, Other included, no longer show up on Home by themselves.
- **To-do list card**: typing in the card no longer loses focus when an on-screen keyboard makes the window smaller.

## 1.31.1

- **Biggest consumers** (*energy page*): the list shows the first twelve, and *Show all* opens every device that used something in the period.

## 1.31.0

- **Card colours** (*Settings → Look*): a second row of dark card colours, and *Cards when on: Fill or Glow edge*. With the glow edge, cards that are on stay glass and get an edge and a glow in the highlight colour.
- **Light mode** (*Settings → Look → Mode*): the dashboard can be light, dark or follow Home Assistant's light or dark mode, set on each screen. Every background has a light counterpart. Popups, the settings, the night view, the screensaver and the camera full screen stay dark for now.

## 1.30.0

- **Maintenance popup**: every entry shows its room, taken from the device when the sensor itself has none.
- **Room pictures**: with the light on, the room card keeps its picture bright with a warm edge instead of covering it.
- **Modes chip**: dropdown helpers (input_select, select) can be modes too. The chip shows the chosen option and the popup lists all options to pick from.
- **Kia and Hyundai cars** (kia_uvo): the car and wallbox popups find them, with the drive battery rather than the 12 V one, plug, charging and range. Plug sensors that report True or False are understood too.
- **Columns** (*Settings → This screen → Tile size*): separate column counts for Home and for room pages.
- **Hide by label** (*Settings → Hiding*): pick labels from Home Assistant. Anything with one of them on the entity or its device is left out, everywhere or only from security, the maintenance popup included.
- **Energy costs** (*energy page*): costs come from Home Assistant's cost statistics when there are some, so dynamic tariffs are counted hour by hour. The price line shows the average paid, with the current price as a hint, and the biggest consumers use the average; gas likewise.
- **Camera controls in full screen**: pan, tilt, presets, light and siren also in the full-screen camera view, fading out after a few seconds; in the night view a tap on a large camera opens it.
- **To-do list card** (*edit mode → Home*): a card for one to-do list, to tick off items and add new ones right on Home.
- **Sidebar per page** (*Settings → This screen → Sidebar*): pick the pages where the Panel layout's sidebar is hidden, like Security for full-width cameras.
- **Tabs in the sidebar** (*Settings → This screen → Sidebar*): in the Panel layout the tabs can sit in the sidebar, and the bar at the bottom goes away.
- **Weather effects** (*Settings → Look*): light rain, snow or a flash now and then behind the dashboard, following the weather. Off by default and in Lite mode.
- **Person popup**: the map behind the card is brighter, and *On the map* opens a large map in HausPanel with the zones and the other people.
- **Integrations worth adding** (*Settings → Worth a look*): a list of integrations HausPanel knows that aren't set up yet, with what they bring and a link to add them. Entries can be dismissed.
- **Climate overview**: a room with several thermostats lists all of them on a tap, and the climate card on Home opens the climate popup instead of a single thermostat.
- **Hue rooms and zones** (*Settings → Rooms & devices*): a new switch shows the lights of Hue rooms and zones as lights of their own in the light chip, both light popups and the rooms. Off by default, since they then count next to their lamps.

## 1.29.1

- **Leaving home and weather heads-up**: Tankerkönig and NINA status sensors no longer count as open windows or doors, and the rain, storm and frost heads-up leaves out what is hidden under *Settings → Hiding*.
- **Christmas welcome window**: "Not now" closes it for everyone, also when changes are locked to admins.
- **Climate overview**: rooms you have hidden no longer show up in the climate overview or count in the Climate chip's temperature range.
- **Replace soon** (*maintenance popup*): a sensor whose name merely contains "ink", like Starlink, is no longer taken for an ink cartridge.
- **Lock changes** (*Settings → System*): the lock always comes from the shared settings, so it also holds for people with their own settings, and only admins can change it. With "Admins only", the menu button for Home Assistant's sidebar is hidden for everyone else.

## 1.29.0

- **Photos in the screensaver**: HEIC photos from Immich show up now. Immich hands out its own rendered picture for them, so only HEIC files from other sources are skipped.
- **Energy page** (*Right now*): the House tile shows the house's use, grid plus solar plus battery, like the energy chip, and the grid gets its own tile. The picker under *Settings → Rooms & devices → Energy* is called Grid right now.
- **Night view on a switch** (*Settings → This screen → Night view*): besides sunset or a time, the night view can follow a switch or helper in Home Assistant, so a good night routine can send the tablet to sleep.
- **Calendar colours**: a colour set on the calendar in Home Assistant is used as the default; a colour picked in HausPanel still wins.
- **Today card** (*Settings → Home*): pick how many events and to-dos it shows, 3, 5, 8 or all.
- **Security page**: doors, windows and locks that are open or unlocked show as pills right under the summary, without opening the popup.
- **EMS-ESP hot water** (*heat pump popup*): the charge duration is shown in the hot water button instead of a separate note with the same name.
- **Room popup → Customise**: devices can be sorted by dragging, like on the room page.
- **Camera controls** (*camera popup*): Reolink pan and tilt buttons, its home position and presets show up, status lights are left out, and each camera can take its controls from another device, like a Reolink camera shown through Frigate (*Settings → Security → Cameras*).
- **Wallbox popup**: the wallbox name gets two lines and the icon of its power entity, and without evcc the car shown is the one at home that reports a plugged in cable or charging, not just the first car.
- **Photos in the screensaver** (*Settings → This screen → Screensaver*): two portrait photos side by side on a landscape screen, two landscape photos stacked on a portrait screen.
- **People in the header** (*Settings → Home → Header*): pick which people show at the top, without hiding anyone in Home Assistant.
- **Fuel prices** (*Settings → Home → Status chips*): with the Tankerkönig integration, a fuel chip shows the cheapest price of the fuel you pick, and a tap lists the stations with their prices and whether they are open.
- **Links** (*own pages, favourites and the tab bar*): add a link with a name and an icon that opens another Home Assistant dashboard or an external address.
- **Thermostat presets** (*thermostat popup*): all presets like comfort, eco or sleep show as chips. *Settings → Access* gets Change thermostats, to keep people who are not admins from changing them.

## 1.28.0

- **Colour per calendar** (*Settings → Calendar and weather*): pick a fixed colour for each calendar, used for the dot before an event and in the month view. Automatic keeps the colour by its place, as before.
- **Volkswagen cars**: the car popup reads the door locks from volkswagen_connect's diagnostic sensors when the car has no others, so Locked shows again, and the bonnet lock no longer counts.
- **Phone fixes**: *Pick modes* in *Settings → Home* moves below its label instead of running off the screen, and long moon phase names in the weather popup take two lines instead of being cut.
- **Step-by-step guide for Access**: the link in *Settings → Access* now leads to its own guide.

## 1.27.0

- **Rules for everyone** (*Settings → Access*): the rules for all dashboards can be set per person, so one user gets a camera unblocked or another loses the locks. The rules moved from *Settings → System* to their own tab *Access* (admins only), laid out as who, where, hidden devices and features.

## 1.26.0

- **Rules for everyone** (*Settings → System*): devices and features can now be set for all dashboards at once, next to the rules for a single dashboard.

## 1.25.0

- **Rules for everyone** (*Settings → System → Rules for everyone*): admins can hide devices, like certain cameras, and switch off features such as cameras, locks or the energy page for everybody who is not an admin, per dashboard.

## 1.24.0

- **Power per room** (*room popup → Customise*): pick several power sensors for a room, like a meter on each of its fuses. The popup adds them up, and today's use too when each of them has an energy sensor.

## 1.23.0

- **Waste chip**: a pickup that comes from both the sensors and the calendar of Waste Collection Schedule shows once, without the device name in front, and waste sources hidden in HausPanel no longer count.
- **Volkswagen cars**: the car popup reads the plug from volkswagen_connect's connection state sensor, and it no longer says "not plugged in" when the car has no plug sensor at all.
- **Delayed start** (*appliance popup*): Home Connect dishwashers and washing machines can be started later right from the popup, and while they wait the popup shows when they start and when they will be done.
- **People in the header** (*Settings → Home → Header*): a new switch hides the people at the top right.
- **Fronius Wattpilot** (*wallbox popup*): the popup finds a Wattpilot from the wattpilot integration, with its charge mode (Default, Eco, Next Trip), the charging current and a start and stop button.
- **Power per room** (*room popup → Customise*): pick a power sensor for a room, like a meter on its fuse, and the room popup shows its power and today's use at the top.
- **Paket Tracker** (*parcels chip*): parcels from the parcel_tracker integration show up in the parcels chip, and *Only mine* (a personal setting) shows just your own parcels and the ones for everybody.
- **Outdoor temperature** (*Settings → Calendar and weather*): pick your own temperature sensor for the temperature in the header, the sidebar and the screensaver; the weather still gives icon and forecast.
- **Devices with a power meter only** show among the room's other devices in the room popup, not under More in this room.
- **Biggest consumers** (*energy page*): a device that Home Assistant's energy settings list as part of another one is no longer subtracted twice, so "Not measured separately" is right again.
- **Heating circuit** (*heat pump popup*): with flow and return sensors for the heating circuit, the popup shows the circuit behind the tank, the spread between flow and return, and the circuit's flow in the history.
- **Nibe heat pumps** (nibe_heatpump, F series with EB101): the heat pump popup finds them by their register numbers, whatever the entities are called.
- **Hot water button** (*heat pump popup*): starting a hot water charge takes two taps now, like the wallbox charge mode, so a stray tap on a wall tablet doesn't start one.
- **Room temperature with a sauna** (*room popup → Customise*): a thermostat reading over 50° no longer stands in for the room temperature, and you can pick which thermostat the room popup shows in its ring.
- **Photos in the screensaver** (*Settings → This screen → Screensaver*): pick a folder or album from Home Assistant's media sources, like Immich, Synology Photos or a network share, and the screensaver shows its photos with clock, weather and events on top.
- **On now**: a light group that stands in for its hidden lamps shows up under On now, like in the light popup.
- **Hidden Home Assistant sidebar** (*Settings → This screen*): the Panel layout and the Focus home now show the menu button to open it, like the other layouts.
- **Camera controls** (*camera popup*): pan and tilt buttons, the floodlight and the siren of the same camera device show up in the camera popup, also when their tiles are hidden in the room.
- **Columns** (*Settings → This screen → Tile size*): pick a fixed number of columns for this screen, like three room cards side by side. Auto keeps today's behaviour.
- **Room pictures** (*Settings → Rooms*): a room card can show the picture set on the area in Home Assistant, with a shade over it so the text stays readable. Off until you turn it on.
- **Moon phase** (*weather popup*): with Home Assistant's Moon integration, the moon in the night sky shows its real phase, with the phase's name.
- **Person popup** (*tap a person in the header*): shows where the person is, with zone, address and distance from home, and the phone's battery, Wi-Fi, steps and ringer mode from the Companion app. A faint map behind it can be switched on under *Settings → Home → Header*.

## 1.22.3

- **Christmas popup**: the devices stand in two columns on every screen, not only on a wide one, so a house full of fairy lights fits without scrolling, and all the tiles in a group are the same height even when a long name needs two lines. The tile itself switches now, like every other light in HausPanel — a tap turns it on or off, holding opens the details — and the separate switch on the right is gone.
- **Large homes**: HausPanel does much less work on each update from Home Assistant, and the house-wide questions behind rooms, machine tiles and sockets are worked out once per screen instead of once per room. With a few thousand entities, taps, popups and the history in them stay quick.

## 1.22.2

- **Cameras**: pictures and live views no longer ask Home Assistant with an expired camera token after the screen slept or the connection dropped. Each such request counted as a failed login, so a wall tablet showing cameras could get its address banned and had to sign in again and again.

## 1.22.1

- **Popups**: closing a popup no longer blocks taps on the page behind it while it fades out, which on a busy screen could take seconds.
- **evcc wallboxes**: the wallbox popup shows the car evcc reports at the charge point, with its charge level and range, instead of always the first car in Home Assistant. With nothing plugged in it shows no car at all.

## 1.22.0

- **Christmas** (*Settings → Home → Christmas*): a new switch keeps the Christmas devices out of On now, so the lights that glow every evening no longer push everything else down.

## 1.21.1

- **Sidebar panel** (*Settings → This screen → Sidebar panel*): the cameras show a red Live dot once the live picture runs, and the calendar can show a chosen number of events and how far ahead (today, 3, 7 or 14 days).

## 1.21.0

- **Rooms tab**: the view buttons no longer sit on top of the edit and settings buttons.
- **Rooms tab**: a fourth view, Fit to screen, sizes the rooms so all of them fit on the screen at once.
- **Scenes in the sidebar** (*Settings → This screen → Sidebar panel*): the scene buttons can be large, one per row with the whole name, instead of two small ones per row.
- **Cameras in the sidebar** (*Settings → This screen → Sidebar panel*): pick one or more cameras to show live, one below the other, in the left panel. A tap shows a camera full screen.
- **Energy page**: the chart and the biggest consumers fill the screen on tablets, and the cards above no longer cut their labels.

## 1.20.1

- **3D printers** with English entity names no longer show up a second time in their room as a washing machine.
- **Devices with a power meter only** also show under *On now* while they are on.

## 1.20.0

- **Ad blockers**: a panel file was named like a known tracking script, so ad blockers using EasyPrivacy (uBlock Origin, for example) could keep the panel from loading. It has a new name now.
- **Motorized windows** are no longer treated as shades: the shades chip, the room's shade buttons, floor buttons and the Good night check leave them alone. They keep their own tile in the room.
- **Machine sockets** (*printer popup → Socket*): the printer popup has a button for its socket, also while the printer is off. On a power strip only the machine's outlet is folded into its popup, the other outlets stay in the room, and the socket can be picked by hand.
- **Parcels popup**: no longer shows "nullnull" below the list when nothing was delivered in the last two days.
- **Update note**: a screen that still runs the old HausPanel after an update, like the Companion app kept in the background, now offers "Reload", and the bug report info shows the version that really runs.
- **Favourites** (*Home → Add favourite*): a room's folder in the picker lists its group helpers and the devices added to the room by hand, so a light group can be picked there too.
- **Tilt for blinds** (*long press a cover*): covers with adjustable slats, like Venetian blinds, get a slat slider in their popup, or buttons to open and close the slats when that is all they can do.
- **Timer** (*long press a light, switch or window*): besides the fixed times there is "Other time", in steps of 15 minutes up to 12 hours.
- **Home Connect appliances** (*appliance popup*): state and program come from the right sensors, a delayed start shows as starting later, remaining time, finish time and an open door show up, also with the renaudallard integration.
- **Stellantis cars** (Opel, Peugeot and others via stellantis-vehicles): the car popup finds them in any language, with charge level, range, charging end, mileage, service, doors and whether the car is locked, and shows the picture from the tracker when there is no other.
- **Socket power**: a power or energy sensor that the integration files under Diagnostic, like with Tuya Local, is used when the device has no other one.
- **Light chip**: counts the same lights as the room cards, also a light group that stands in for hidden lamps and lights without a room.
- **Hidden** (*Settings → Hiding*): a device type or integration you switch on no longer jumps to the top while the settings are open.
- **Room popup with several thermostats**: each one shows with its own name and icon, and the ring says which one it shows.
- **Own pages** (*Settings → Navigation*): pick an icon for each page.
- **Rooms tab**: follows the order of the rooms on Home until you sort it yourself.
- **Devices with a power meter only** (*edit mode → power sensor tile → Device*): a power sensor without a switch, like an oven on a metering relay, can show as a device that is on above a threshold, with how long it has been on and what it used today.

## 1.19.0

- **Russian** texts, following Home Assistant's language. Thanks to @k-rts.
- **Thermostat dial**: the coloured arc stays in its track when the dial is turned quickly.
- **EMS-ESP heat pumps**: "Running now" shows the compressor, the heating circuit pump and the hot water circulation, and the fan turns with the compressor speed.
- **Light groups**: a room that holds nothing but a group helper shows up with that group now, whether its lamps sit in another room, have no room at all, or are hidden in this one.
- **Window timer** (*long press a window*): motorized windows can close on their own after 10 minutes to an hour, like the light timers. Garage doors and gates never get one.
- **Home Assistant notifications** (*Settings → Home → Notices*): notifications from Home Assistant show up as a notice on Home, and a tap lists them to read and dismiss. Off until you switch it on.
- **Volkswagen cars** (volkswagen_connect): the car popup finds them without a device tracker, with charge level, fuel, range, charging, service, and doors, windows and locks from their own sensors. They fill the car ring in the wallbox popup too.

## 1.18.0

- **evcc charge mode and limit** (*wallbox popup*): evcc charge points get the charge mode row (off, now, pv and so on) and their charge limit with minus and plus, and "Full at" shows evcc's remaining time while charging.
- **Room temperature**: a temperature from a device that also measures power or energy, like a relay or an energy meter in the fuse box, is only used when the room has nothing better, and never when it has a thermostat.
- **Water costs**: with a water meter in litres, costs are no longer 1000 times too high. The price counts per m³ (or gallon), as in Home Assistant's energy settings.

## 1.17.0

- **Group light buttons** (floor, room, all lights off): lamps that didn't follow get a second try on their own, one at a time, and Home Assistant's own error messages no longer cover the "Try again" button.
- **Room popup → Customise**: lights can be marked as not counted and measuring sockets as meter only right there, not only in edit mode on the room page.
- **Several wallboxes**: wallbox tiles in a room show their device's name when there is more than one wallbox, like the buttons in the energy popup.
- **SolaX HAC charge mode** (*wallbox popup*): pick the charger's use mode (Stop, Fast, ECO, Green) right in the popup; the run mode still shows what the charger is doing.

## 1.16.0

- **More devices when leaving** (*Leaving home → More devices*): pick switches and media players, like a TV or a coffee machine. They show up in the window while they are on and are switched off with the rest.
- **HACS**: HausPanel is in the HACS default list now. Search for it in HACS, no custom repository needed.

## 1.15.0

- **Panel files** are served through Home Assistant's own static file handling, so loading a dashboard no longer checks files on Home Assistant's event loop, which could stall it on slow storage like an SD card.
- **Parcel links** only open for http and https addresses from the parcel sensors.
- **evcc wallboxes** (ha-evcc integration): the wallbox popup finds every evcc charge point, with its charging power, this charge, the total, whether a car is plugged in or charging, and the car's charge level and range from evcc. With several wallboxes, the energy popup has a button for each.
- **EMS-ESP hot water** (*heat pump popup*): the hot water button starts and stops a hot water charge through EMS-ESP's dhw charge switch, and defrosting and a compressor fault show up as such.
- **EMS-ESP heat pumps** (Buderus and others over MQTT): the heat pump popup finds them without a water heater entity and shows heating or hot water from the compressor activity.
- **SolaX HAC wallbox**: the wallbox popup finds a SolaX HAC from the solax-modbus integration, with its charging power, this charge, the total and whether a car is plugged in or charging.
- **Portuguese** texts, following Home Assistant's language (Português and Português (Brasil)).
- **Music search** (*player popup*): the search field finds songs, artists and albums as well as playlists in Music Assistant, and a tap plays it on that speaker.
- **Lights that don't count** (*edit mode → light tile*): mark a light like a word clock or an aquarium as not counted. It keeps its tile and switches as usual, but the room card, the dots, the room, floor and home buttons, Leaving home and the Good night check leave it alone.

## 1.14.1

- **Older iPads** show the panel again. On an iPad that Apple no longer updates (iPadOS 15, so an iPad Air 2, mini 4 or iPad 5), the panel stayed blank with "Unable to load custom panel" — since 1.6.4 one room rule used a regular expression that Safari reads only from 16.4. The rule is written differently now and works the same.
- **Leaving home**: tap a device in the window to leave it alone when you go, like a motion light outside. It moves to "Left alone" and can be brought back from there.

## 1.14.0

- **Several inverters** (*Settings → Rooms & devices → Energy*): every solar source from Home Assistant's energy settings counts now, in the live power, the energy and solar popups, and each gets its own power sensor.
- **Battery charge level** (*Settings → Rooms & devices → Energy*): the battery shows its charge level in the energy popup and on the energy page, and its power and charge sensors can be picked by hand.

## 1.13.0

- **Grouped notices** (*Settings → Home → Notices*): give notices the same group, like all pollen sensors, and they show as one notice that lists which of them are on.
- **NINA warnings** no longer show up as a detector alarm on Home and in the security popup. Add them under *Settings → Home → Notices* to see them as a notice.

## 1.12.0

- **Christmas** (*Settings → Home → Christmas*): a Christmas chip on Home from the first Sunday of Advent to 7 January. Its popup switches your Christmas lights (all on, outdoor only, all off), counts down to Christmas Eve and shows sunset and power. Lights are found by a "christmas" label, by their name or added by hand. It stays off until you turn it on; a welcome window offers it once.
- **Modes chip** (*Settings → Home → Status chips*): pick the switches and helpers you use as modes, like a guest or party mode. The chip shows which one is on, and a tap switches each of them.
- **Security badge**: doors, windows and locks hidden in the security popup no longer count on the badge, the security card, the security page or the SecurityPanel.

## 1.11.0

- **Baby monitor with sound**: a speaker button in the baby monitor and its full-screen view turns the camera's sound on and off, and each screen remembers the choice. Needs a camera that sends sound; it plays only while the baby monitor is open.
- **People in the header**: a person that is hidden in Home Assistant (*entity settings → Visible*) no longer shows up in the header.
- **Remote control** (*player popup → Remote*): one column on every screen, like a real remote, with the same buttons throughout and a touchpad instead of the arrow pad (swipe to move, tap for OK). The arrow pad can still be picked on each screen.
- **Weather warnings in notices** (*Settings → Home → Notices*): a DWD or NINA warning shows its headline, and a tap opens the full text with the time it applies.

## 1.10.0

- **French README** (README.fr.md). Thanks to @Marlboro62.
- **Security popup**: doors, windows, gates and locks show their room first and their name below, so two windows that are both called "Window" can be told apart. A name that already contains the room stays as it is.
- **Meter readings** on the energy page: a card that opens the current readings of the grid, gas and water meters from Home Assistant's energy settings.

## 1.9.0

- **Security badge** on Home, the security card, the security page and the SecurityPanel count the same things as the security popup. A lock that shows once together with its lock sensor, like a car's, no longer counts as open while it reports unknown or unavailable.
- **Light groups** (*room → Customise → Add devices*): group helpers can be added to a room by hand now. They still don't show up on their own, and the floor buttons, the Light chip and the room counts keep using the single lamps.

## 1.8.0

- **Detector alarms on Home** (*Settings → Home → Notices → Detectors*): a red notice on Home while a smoke, leak or gas detector raises the alarm, with its room and what it found.
- **Weak detector batteries**: a notice on Home when a detector's battery is at 20 % or less. Devices you put aside under *Maintenance* don't count. Both can be switched off together.
- **Battery in the energy popup**: the home battery is its own circle below the grid. The line runs into the battery while it charges and into the house while it gives.
- **Energy chip** (*Settings → Home → Status chips*): shows the grid as before, or the whole house with solar and battery.
- **Water** on the energy page: a card with litres, cost and the change to the day before, and a thin row of water bars below the chart. A tap opens today, this week and this month, and the flow right now when there is a flow sensor. Uses the water meter from Home Assistant's energy settings.
- **Night view** for wall tablets (*Settings → This screen → Night view*): at night the tablet turns into a security screen with the chosen cameras live and large, the rest small, locks, gates and open doors, and the alarm modes. Night by the sun or set times. A tap shows Home for 2 minutes. Pick whether it takes the screensaver's place at night or both come.
- **Leaving home** now lists thermostats that are heating. Tick them and they go to their away or eco mode, or off if they have neither. Off by default, and *Undo* puts them back too.
- **Remote** in the player popup: a player whose device has a remote in Home Assistant gets a second tab with the arrows, OK, back, home and menu, next to volume, source and playback. Held arrows repeat. Works with Apple TV, Android TV, Roku, Samsung, Sony Bravia, Philips and LG. Players without a remote look as before.

## 1.7.2

- **Leak and gas sensors** are no longer called smoke alarms. The group in the security popup is named after what it holds: smoke alarms, leak sensors, gas detectors, or detectors for a mix, with a matching icon and alarm text like *Water detected!*.
- **Home battery** on the energy page: charging no longer counts as use and discharging does, as in Home Assistant's own energy dashboard. The battery gets its own part in the chart, and what came out of it counts for self-sufficiency.
- **Energy popup**: the house total includes the battery, and a tile shows whether it charges or discharges right now.
- Energy settings in the older format (grid power under *power*, meter under *flow_from*) are read too. Before, the energy chip and today's grid use and cost were missing there.

## 1.7.1

- **Time to air** (*Settings → Home → Notices*): a notice on Home for each room with 1400 ppm CO₂ or more, or 70 % humidity or more. Not while a window in the room is open, and not for outdoor rooms or sensors.
- **Lock changes** (*Settings → System*): Edit and the settings for everyone, only for admins, or only with a PIN. With *Admins only* the buttons are gone for everyone else. After the PIN they stay open for 10 minutes. Meant against changes by accident on a family tablet, Home Assistant's own user rights still apply.
- **Timers in the room popup**: the Light and Switches tiles show when the next one goes off, and each lamp and switch in the list shows its time left.
- README: new screenshots, and after an update restart Home Assistant (a reload of the integration is not enough).

## 1.7.0

- **Screensaver** for wall tablets (*Settings → This screen → Screensaver*): after 2 to 30 minutes without a touch the screen shows the time, the date, the weather and what is left of today. It moves a little every minute and is darker at night. A tap brings HausPanel back, and so does the doorbell. Not on the phone or the security screen.
- **Timers** for lights, switches and fans: hold a tile and pick *Switch off in* 15 min, 30 min, 1 h or 2 h. The tile shows how long is left. Home Assistant runs the timer, so it also works with the tablet off and after a restart. Switching off by hand ends it.
- **Window open, heating on** (*Settings → Home → Notices*): a notice on Home for each room where a window is open while its heating runs. A tap opens the thermostat.
- **Floor, room and home buttons** switch the lights a few at a time instead of all in one go. Some integrations got too many commands at once and lamps were left behind. Lamps that didn't follow are now named, with *Try again*.
- **Info for a bug report** (*Settings → System*): versions, panel, layout and device in a few lines to copy into an issue. Nothing personal goes in.

## 1.6.7

- **Music card** on Home now looks like a room card: the room on top (or the source when the player has no room), title and artist in the middle, progress and round buttons for play/pause and next below. While something plays or is paused, its cover sits dimmed behind the card. When the card is low, like on the phone, the artist is left out.

## 1.6.6

- **Update notice**: after an update HausPanel tells you when Home Assistant still runs the old version and offers *Restart* (admins only, tap twice). A screen that still shows older code than Home Assistant offers *Reload*. Both can be closed with ×. This works from the next update after this one.

## 1.6.5

- **Long room names** (*Settings → Rooms*): when a name doesn't fit next to the buttons, cut it with … as before, set it smaller, or let it wrap onto a second line.

## 1.6.4

- **Room temperature with a decimal** (*Settings → Rooms*): shows 21.7° instead of 22° on the room tiles.
- Rooms whose name sounds like something else now find their thermometer: an attic called *Dachboden* was taken for a floor sensor, a *Wintergarten* for the garden outside.

## 1.6.3

- **Gas and battery** on the energy page: a gas card in the unit of your meter (m³ or kWh) with its costs, and a battery card with what it gave and what it took. Both come from *Settings → Dashboards → Energy*. Thanks to @ComPExperTR.
- **Turkish**, translated by machine like the other languages besides English and German. Thanks to @ComPExperTR.

## 1.6.2

- Parcels: the sensors are now found by what they are, not by their name, so the chip also works when the parcel sensors are named in another language or renamed. Pickup and outgoing lists are left out as before.

## 1.6.1

- **Parcels** are now a status chip at the top of Home, like Waste and Maintenance: it shows when the next parcel comes or how many are on the way, and only while one is coming or just came. A tap opens the list with the parcels on their way and the ones delivered in the last two days; a tap on a parcel opens its tracking page. Switch the chip off under *Settings → Home → Status chips* or with − in edit mode. The parcel list further down on Home is gone.

## 1.6.0

- **Notices** (*Settings → Home → Notices*): pick entities of your own, like a helper for *Mail is here* or a washing machine sensor, and they show on Home only when they matter. Switches and helpers show while on; sensors and lists at the states you enter (several separated by commas, or a number like `>0`). A helper is cleared with the tick on its pill.
- **Parcels**: with the [parcel integrations](https://ha-parcel-integrations.github.io/) (one per carrier, or their aggregator) Home shows the parcels on their way: sender, carrier, status and when it comes, the next one first. A tap opens the tracking page. Switch them off under *Settings → Home → Notices*.
- Rooms with only a door contact, a motion sensor or other sensors now show up as well, with those sensors on their page.
- Scenes: *Tap to confirm* no longer runs out of the pill on the phone and in the side panel; long scene names end in "…".

## 1.5.3

- **Settings** on a big screen: a bigger window with the tabs as a list on the left. Sections with a single switch are merged (Rooms: opening, presence, scenes and shades in one place; Look: classic popups under Style), long lists (speakers, energy devices, cameras, device types, integrations) show their first six and *Show all*. On the phone, two-way choices sit below their label.
- Rooms with nothing to switch but a thermometer or another reading (a cellar, a storeroom) now show up, with their temperature, and their page shows what they measure.
- Room popup: the room's temperature shows once, on top, not again under *More in this room*.

## 1.5.2

- Settings → Energy on the phone: the sensor pickers sit below their label in full width instead of running over it. Other pickers in the settings shrink instead of overflowing.

## 1.5.1

- **Settings → Rooms & devices → Energy**: pick which sensor shows the house's, the solar roof's and each device's power right now, or leave a device out. Use and costs still come from Home Assistant's energy settings.
- A meter with three phases or several channels now shows its total instead of phase A.
- **Cameras**: the second, smaller stream of a camera (Reolink *fluent*, UniFi *low*, *sub* …) and still pictures of the last event start switched off on the Security page. *Settings → Security → Cameras* switches them on.

## 1.5.0

- **Floor buttons** in the room list (phone and tablet): next to each floor's name, one button switches all its lights off (or on when all are off), two more move all its shades up or down. Each shows only when the floor has such devices.
- Buttons that need two taps (gates, the doorbell opener, scenes) now say *Tap to confirm* after the first tap.
- **Favourites**: the picker has *Cards* on top: *Now playing* (the music card, whatever plays right now), Security, Climate and Today can be added like rooms and devices.
- **Settings → Rooms & devices → Speakers & TVs**: one switch per player; off hides it everywhere in HausPanel. The Media page and its player buttons list the same players as the rooms, each once.
- Media players that can't be reached get no tile; they come back by themselves once they are online again. Players that are just off stay.
- **Music Assistant**: its players, which come without a room, join the room of their twin (the speaker's own player with the same name or device name) and stand for it there, so a room shows the player that is really playing. Players with no twin get no tile under Other but still show on Home's music card while they play.
- **Gate and garage popup**: after the second tap it says *Sent – waiting for the door to move*, and when the door hasn't moved after 20 seconds, or Home Assistant refuses the command, it says so. Doors that can't stop (many garage openers) keep Open and Close while moving instead of showing a Stop that does nothing.
- A pool's filter pump is no longer shown like a washing machine, and a machine seen by two integrations (Home Connect and WashData) shows once.
- Browser Mod's own entities (the browser's "screen" light, media player and tab camera) stay out of rooms and security.
- Presence ignores sensors of things that move themselves (a car's *moving*, a phone): a sensor whose device has a device tracker doesn't count.
- **Presence in rooms** (a personal choice, *Settings → Rooms & devices → Show presence in rooms*): a small person on room cards and in the room list while someone is there, and in the room popup how long it has been quiet. Presence and occupancy sensors count; a room's motion sensors only when it has none, so a second, slower sensor of the same device doesn't count twice.

## 1.4.2

- Security popup, the settings list and the Security page use the same icons as the pills: a gate contact set up as a door shows a gate there too.
- Cameras: the red dot on a camera pulses only while pictures really arrive; while connecting or when a stream stalls it is grey.

## 1.4.1

- **Panel layout, left side**: *On now* can show under the scenes (Settings → This screen → Side panel), small and two per row; the scenes there are two per row too.
- Security pills: a gate allowed to be open says *OK until 19:00* instead of a text that ran out of the pill; a gate contact set up as a door gets a gate icon; long second lines end in "…".
- Status chips keep one line, so on the phone the Waste chip is as tall as the others.

## 1.4.0

- **Waste chip**: with Waste Collection Schedule or a waste calendar (Abfall, Müll, Waste, Trash, Bin …), a chip shows on Home the day before and on the day of a pickup (*Tomorrow: Yellow bin*), coloured by kind of bin; a tap shows the next two weeks.
- **Motion in the room popup**, a personal choice in *Settings → Rooms & devices*: *Motion now* or how long the room has been quiet.
- **Back up and restore** in *Settings → System*: the panel's settings as a file, and loading them back after a confirmation.
- **Take settings from another panel** (same place): from MobilePanel, HausPanel or SecurityPanel, either the house settings (hidden devices, door time windows, Security page cameras, doorbell, baby monitor, calendars, weather …) or everything.
- **Lite mode** in *Settings → This screen → Effects*: no blur, glow or endless animations. *Automatic* turns it on when the screen seems slow.

## 1.3.1

- Last movements: a **full screen** button next to the close button. On the iPhone the clip itself goes full screen.
- Edit mode: the **status chips** on Home can be dragged with a finger (the page no longer scrolls away) and no longer flip back and forth between chips of different widths; tiles sort the same steady way.

## 1.3.0

- **Maintenance** also lists devices that went quiet (a temperature, humidity or battery sensor without news for two days) and consumables that are nearly used up (filters, brushes, mops, dust bags, toner, ink at 10 % or less). Each can be ignored like the others.
- **Worth a look** at the top of the settings: devices without a room, rooms without a floor, cameras that can't be reached, each linking its guide.
- The last movements in the security popup only show when Frigate is there.
- **Clips play on the iPhone**: the last movements load the short clip first and play it from memory, since Home Assistant passes Frigate clips on without the byte ranges iPhones need. A spinner shows while it loads; without a clip yet, the snapshot.
- GitHub: forms for bug reports, ideas and translations; the README explains how to fix a translation and shows a short demo.

## 1.2.0

**New for everyone**
- **Welcome**: the first time you open HausPanel, three short steps: your rooms (how many were found, how many devices have no room), the layout for this screen, and where the settings and guides are. *Settings → System* shows it again.
- **Step by step**: guides in English and German in `docs/`, and a link to the right one on every settings tab.
- **More languages**: French, Dutch, Spanish, Italian, Polish and Swedish, besides English and German. The font now has the extended Latin letters too.

**Rooms**
- **Rooms tab**: on tablet and desktop every room at once, by floor, as cards, rows or compact rows. A tap opens the room popup, holding opens the room page (with *All rooms* to go back).
- **Shades in the room popup**: one wide tile with a slider that sets all shades of the room at once; expanded, one slim line per shade with its own slider, up and down (Stop while moving).
- Settings: *A tap on a room opens* with two clear choices, room at a glance or full room page.

**Security**
- **Cameras** in *Settings → Security*: which ones the Security page shows, and which ones the last movements come from.
- **Last movements** per person: the camera button next to them picks the cameras just for you; Home Assistant keeps the choice with your user.
- **Leaving home** and **Good night** warn when windows are open and rain, a thunderstorm or frost is coming in the next hours.

**Other**
- Status text on room cards stays on one line in every language.
- German texts now say *Sicherheits-Popup* and *Babyphone* throughout.

## 1.1.0

**Settings**
- New **Security** tab: watched doors, gates and locks (order, shown or hidden), when each may be open, the parts of the security popup, good night check, doorbell and baby monitor in one place.
- Every settings tab starts with one line on what it is for.

**Security**
- **May be open**: a time window per door, gate or lock (with weekdays, overnight works) in which it being open is not a warning.
- The Security chip and the security page open a popup: what is open, the alarm with its modes, smoke detectors, the last movements from Frigate with short clips, and Leaving.
- The security popup fits on one screen; a pencil arranges its parts.

**Rooms**
- Room popup with temperature ring, big tiles for light, shades, music and switches; per room you choose which sections are open by default.
- Shades as a draggable window with up, 50 %, down and stop, also for all shades of a room at once.
- Room tiles on the phone all have the same height; long names get a little smaller.

**Popups**
- Weather on one screen: sky for the time of day, feels like, humidity, wind, sunrise or sunset, the next hours and 7 days with rain.
- New or reworked popups for the wallbox, solar, heat pump, car, appliances and the good night check.

**Other**
- Cameras are told apart indoors and outdoors by their room, not by their name.

## 1.0.0

First release.
