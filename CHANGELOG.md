# Changelog

## 0.38.105

- Phoenix 0.6 shows a top view of the G-code around your resume point. Pick an earlier record to compare paths, layer height, Z-hop, speed and slicer feature.
- The recovery demo lets you compare a raised travel move with points on the layer.

## 0.38.104

- Filaload has its new logo in the menu.
- Filaload's own switches no longer show as separate tiles; its page and card show them.
- Put the menu in your own order: in Customize, drag its pages to a new place, the others make room. The Dashboard stays first. The eye on a page hides it or brings it back.

## 0.38.103

- Settings > Appearance > Menu > Pages in the menu: show or hide each page of the menu. A hidden page still opens from the search, which now also lists the plugin pages. Thanks to DubMonstaa.
- Smart ETA counts the warm-up: while the start macro runs, the finish time no longer moves on every second. It learns the usual warm-up from this printer's past prints; click the ETA to see what was added. Thanks to DubMonstaa.
- Print Status card: optional Total time, with heating and pauses. Thanks to DubMonstaa.
- HH Console page: Happy Hare Console inside Voyager, on printers that have it. Thanks to DubMonstaa.
- The menu links of a Mainsail theme show in Voyager too, such as RatOS's Configurator, VAOC and Realtime Analysis. Thanks to DubMonstaa.

## 0.38.102

- Screws tilt result: the turn direction is an arrow icon instead of CW and CCW.
- Camera page: a Full window button next to Fullscreen. The camera, picture in picture or all cameras fill the browser window at any size; Close or Esc goes back.

## 0.38.101

- Settings > Appearance > Top bar > Temperatures in the top bar: pick which heaters and sensors show there on every page, such as the chamber. The hotend and bed stay the default.

## 0.38.100

- Phoenix recovery (Phoenix 0.5 and newer): a new window with one button per step. Choose Guided or Auto pilot, tick two checks, then Lift and home, Heat, Prime and Start printing; each step turns green when it is done and opens the next. Auto pilot does all of it after one confirmation, without priming, and counts down before it prints so that you can pick off ooze. Warnings and the reason a print cannot be recovered are shown in plain words, and nothing has to be typed in the console. Printers with an older Phoenix keep the old window.
- Phoenix card: says when something is not being recorded during a print.

## 0.38.99

- Settings > Dashboard > Match other windows: gives the dashboard of this window to every other browser, OrcaSlicer, tablet and phone. Open windows take it over within a few seconds, each keeps its old layout under Saved layouts, and Undo puts them all back.
- Machine page: the left column is wider only while a file is open in the editor, and the open folder is kept when Moonraker is away for a moment.

## 0.38.98

- Filaload (filament loader): on printers that have it, its panel is a page under Lightspeed, and a dashboard card shows the filament path. Click a gate, a tube or the toolhead there to load, unload, preload, eject or choose a spool.
- Login screen: when Moonraker refused the device's address only for a moment (a phone switching between IPv4 and IPv6, a VPN), the page connects by itself once the address is accepted. The trusted_clients example includes local IPv6 addresses.

## 0.38.97

- MMU card: load, unload, check gate, home, the MMU menu and the tool map work while a print is paused, so a failed load can be fixed by hand. They stay locked while the print is running.

## 0.38.96

- Machine page: a config file opened from the file list opens in an editor under it (same tabs, checks and history as the Config files page; a button opens it there).
- Config files: the Machine page and the Config files page keep the same folder and the same open folders.
- Console: with filters on, an error keeps the command it answers.

## 0.38.95

- Sounds & alerts: Print cancelled, for a print cancelled by a macro, an error handler or another screen (a cancel from this page stays quiet).
- More print controls: the print state option is saved with the card's options, so other devices' layouts and restored backups keep what they had.

## 0.38.94

- Top bar while printing: the status pill shows the print's progress, speed and flow, and the print bar under it is left out. New setups start with it; existing settings keep the print bar (Settings to turn it on).
- Print Status card: its parts as options (thumbnail, state and progress, which numbers in which order, fill the card).
- More print controls: Live Z while printing and the extruder otherwise, in one narrow layout (option).
- Devices Customizable and Extruder Customizable cards.
- Tabs card: the options of the open tab's card while customizing, also on a phone.
- Card options button in the title bar is a setting; existing settings keep it, a new setup starts without it. The phone Customize list has a gear for every card with options.
- Console filters: temperature reports, timelapse frame macros and your own patterns. Error lines always show.
- New setups get the newer defaults again (Live Z arrows): settings read from an empty database were taken for saved ones.

## 0.38.93

- Dashboard tiles in Customize: a tile dropped on another takes its place and the tiles in between move one step, instead of the two swapping.

## 0.38.92

- Camera page: the camera's light button next to Snapshot, the same light as on the dashboard camera card.
- Config editor: Copy on a section copies the whole section in every browser; some copied only the line under the cursor.

## 0.38.91

- Downloading many files as a zip waits for Moonraker to finish the archive (a big config folder took over 30 s and fell back to one file at a time); when the zip fails, more than five files are not downloaded one by one
- Config backup card: print history and statistics (the Moonraker database) can be backed up, restored and the backups deleted

## 0.38.90

- Older tablets (Chrome before 97, Safari before 15.4) connect again; the start stopped with "Object.hasOwn is not a function"

## 0.38.89

- Camera full screen has a Close button everywhere, so it can be left inside Orca Slicer's device tab and other embedded browsers that have no Esc key

## 0.38.88

- Camera full screen on an iPhone: Close is on the left, away from where E-STOP sits once it closes; Picture in picture fills the screen; the print box over Picture in picture is smaller on a phone and moves away from the small picture; a camera video that the phone did not start (Low Power Mode) starts by itself or with the first touch, without Safari's play button over it

## 0.38.87

- Camera on an iPhone: the Fullscreen button is there too and fills the screen with the camera (Safari has no full screen for a page part there), so a tall camera is no longer small

## 0.38.86

- Phoenix recovery: Clean and prime is a numbered list done in order (heat, prime, retract, nozzle cleaned); Next opens only when all four are done. A printer with homing_override answers once whether its G28 X Y homes only X and Y (two buttons in Lift and park); the answer is saved on the printer

## 0.38.85

- Phoenix recovery: Lift and park explains the order (Z up, X and Y homed, then the park point) and the second button says Start moving. A recovery saved by an older Phoenix after a config change asks you to confirm that steppers, kinematics and travel limits are unchanged, instead of failing. A printer that homes through homing_override shows how to choose the homing in [phoenix]

## 0.38.84

- Favorites and custom buttons: write a value as ? (SET_PRESSURE_ADVANCE ADVANCE=?) and the button asks for it when clicked, on any command, not only macros Voyager knows the parameters of

## 0.38.83

- Calibrations: one box with a menu on the left (guided calibrations, the calibration commands by kind, Problem Solver) instead of the guided tiles, the Problem Solver and the command tabs stacked on one page. The Phase correction panel grows with its content, so the page has one scroll bar

## 0.38.82

- Phase correction: a dashboard card (on or off with a switch, the newest verified change per motor, a running calibration with its progress and Stop) and a Phase correction tab on the Calibrations page with the plugin's own panel and the camera floating over it, when the printer has Klipper phase correction. A pause left over without a print (a filament runout during a macro) blocks its commands; both show it with a Clear pause button
- Calibrations: the calibration kinds are bigger tabs of one box that holds their content, PA Sensei and Phase correction first. The Phase correction panel starts loading at once and stays loaded when you switch tabs
- Floating camera: dragging it over a page with an embedded panel no longer loses the pointer
- Phase correction page: opens the panel at its current address (/server/phase-correction/), and at the old one on installs that only have that

## 0.38.81

- Dashboard: folding a card with the arrow on its header hid the whole card instead of leaving its title (since 0.38.77)
- Files on a phone: the row of buttons covered the file names. A phone now shows Print and a menu button (the same menu as a long press)
- Customize on a phone: the rename and hide buttons of the tiles above the dashboard sit in a row under each tile instead of covering its value, and the Customize bar has its title on one line and Add card, Undo, Reset, Cancel and Done side by side under it

## 0.38.80

- Phone: the cards on the Machine, Health, Heightmap, Camera, G-code Viewer, Shake&Tune, Calibrations and Printer settings pages fold to their header with the arrow on the right, so a card you do not need no longer has to be scrolled past (remembered per browser). On the Machine page the Config Files card folds too, on every screen
- Dashboard: an Updates card, a small tile like the Phoenix one. It shows a tick and "No updates" when everything is current, otherwise how many and which. Update all asks first, and a tap on the tile opens the list to update one by one

## 0.38.79

- Toolhead (compact): on a short card the steps move to a column on the right instead of covering the arrows, and the card can no longer be made smaller than its buttons need (thanks DubMonstaa, #58)
- Cameras: a camera set in Moonraker's config can be edited for Voyager's own options (frames per second, light button); its name, address, flips and rotation are shown read-only, since Moonraker changes them only in its config (thanks DubMonstaa, #59)
- Top bar: per screen, the Save Config button can show always, only when there is something to save, or not at all; the Upload & Print and Lock buttons can be hidden; a power device can have its own button, switched by holding it for a second (thanks DubMonstaa, #60)
- Health: an on/off switch for the heater alerts (thanks DubMonstaa, #61)
- iPhone and iPad: a long press on a file or folder opens its menu (Rename, Pin, Move), as a right-click does on a computer
- Phones, tablets, Safari and Firefox: bug fixes and improvements (small phones, long translations, dialogs on a phone, menus with Interface size, the Fullscreen button where full screen is not possible)
- Over plain http: Settings now says that system notifications and the screen staying on in Tablet mode need https, instead of looking blocked or doing nothing (Android also counts as no notifications)

## 0.38.78

- Picture in picture: the frame takes the big camera's own shape, so a camera mounted on its side gives a portrait frame like a phone video, and the small picture keeps its camera's shape too (no black band under it in full screen) (thanks Raidy)
- Camera page: the Fullscreen button is hidden while in full screen (thanks Raidy)
- Webcam: a camera turned 90° fills a portrait box instead of staying small in its middle

## 0.38.77

- Camera page: Picture in picture, one camera large and a second one small in a corner, with the print (progress, layer, speed, flow, temperatures) over it; which camera goes where, the corner, the size and the print info are picked in the side card. Made for recording or streaming in full screen (thanks Raidy)
- Camera page: Print pictures, a gallery of the pictures kept at the end of each print, with the file, how it ended and when (thanks Raidy)
- Phone home screen: Voyager has its own icon when added to the home screen (iPhone and Android), and opens as a web app (thanks Raidy)
- All cameras: the pictures fill the page, side by side or in a grid, whichever gives each the most room (thanks Raidy)
- Phone: the settings and other dialogs start under the top bar, so their close button is no longer covered by it (thanks Raidy)
- Lock screen: Bright picture, the camera at full brightness with only a thin shade behind the top and bottom bars (thanks Raidy)
- Webcam: frames per second in the picture's corner, like Mainsail, switched on per camera in its settings (off by default) (thanks DubMonstaa, #47)
- Webcam card: the light button is picked per camera, and a macro can be used as the light (thanks DubMonstaa, #48)
- Settings: a save sends only this screen's changes, so two screens open at once no longer undo each other (thanks DubMonstaa, #49)
- More print controls: a compact card with speed, flow, Live Z and extrude; a small button beside each name puts the value back, Live Z asks first (thanks DubMonstaa, #50)
- Extruder card: choose which firmware retraction values it shows (thanks DubMonstaa, #51)
- All printers: live cameras, and the cards share the row's width; on a phone the header wraps instead of pushing the page sideways (thanks DubMonstaa, #52)
- Dashboard: the idle and printing layouts no longer change each other (thanks DubMonstaa, #53)
- Toolhead: a compact control style like Mainsail's, grey for axes that are not homed (thanks DubMonstaa, #54)
- Phase correction page in the side menu when the printer has Klipper phase correction, with its own web panel; the install command finds Voyager's own nginx site, also with several printers (thanks DubMonstaa, #55)
- Webcam: no stream while the camera cannot be seen, and none left open after leaving the page (thanks DubMonstaa, #56)
- Console: newest first turns the replies inside a block around too (thanks DubMonstaa, #57)
- Dashboard on a phone: Customize changes the phone layout only. Reset puts back only the phone's order and hidden cards and tiles, a tile the computer hides can be shown on the phone alone, and the computer's idle / printing layouts and Restore are left out

## 0.38.76

- Camera settings (crowsnest): the resolution field has an arrow with the usual sizes (640x480 to 2560x1440) and can still be typed freely; the browser's own list looked different on every phone (thanks Raidy)

## 0.38.75

- Dashboard: a layout arranged on a full screen stays a grid in half of the screen instead of turning into the one-column phone layout (thanks Raidy)

## 0.38.74

- MMU (Happy Hare): one filament status strip like Happy Hare's own panel, from the gate sensors and encoder through the bowden and its buffer to the toolhead and nozzle, with the dials in the top corner (thanks DubMonstaa, #43)
- MMU: with an encoder the Flowrate dial shows the encoder's measured flow and the clog detection headroom; the buffer's estimate moves to the FlowGuard dial (thanks DubMonstaa, #40)
- MMU: the gate editor switches between all gates and saves every changed one, with Spoolman spool, name, vendor, material, temperature, colour, availability, load speed override and Reset; the gate name is read from the right field (thanks DubMonstaa, #42)
- All printers: bigger cards with the part preview next to the camera, Pause/Resume and Cancel while printing, E-STOP with a second tap, layer and chamber temperature (thanks DubMonstaa, #44)
- Wobblescope page in the side menu when the printer has Wobblescope (resonance testing and input shaper analysis) (thanks DubMonstaa, #45)
- Dashboard layout: the same browser keeps one layout when the printer is opened at different addresses (thanks DubMonstaa, #46)
- Config editor: the Outline follows the open tab again (switching back and forth between files kept the sections of the previous file)

## 0.38.73

- Faster page load: the page no longer waits on Connecting for several seconds when the config folder holds many files (the start-print dialog read the whole config listing at load; it now reads it when it opens)

## 0.38.72

- PID tuning, heat soaks and other long G-code: the UI waits for them as long as they take. A PID tune of a big bed with a weak heater took over 30 minutes and was shown as failed while Klipper was still tuning (thanks More HP)

## 0.38.71

- Icon picker: the chosen icon stays visible in its colour (it disappeared when the colour was close to the accent), with a preview next to the colours, and the list opens at it

## 0.38.70

- Toolhead card: jogging and typed positions work while a print is paused (park, clear a blob, check the nozzle). Homing, gantry levelling and Motors off stay off for the whole print.

## 0.38.69

- Favorites: a favorite that runs a macro with parameters can ask for the values when it is pressed ("Ask when clicked", e.g. CHAMBER TEMP=?). This also works for commands over several lines (M104 S0, then a macro with MAX=?), on the favorites bar and on custom card buttons.

## 0.38.68

- Live Z: a new setting, Settings > Control > "Live Z arrows follow the Z offset value", makes up raise the Z offset and down lower it on any printer. It is on for new setups; existing setups keep their arrows as they were. Clear becomes a Reset button under the value.
- Webcams: an iframe webcam with a printer path (e.g. /belay-gauge) loads from the printer's main web server, found on its port (80, 81, 4408, ...), instead of showing Voyager inside the card

## 0.38.67

- Extruder card: Retract and Extrude work while a print is paused (purge, filament change); they stay off only while it is printing

## 0.38.66

- Dashboard: on screens narrower than 1100 px the top edge of the first row of tiles is no longer cut off under the favorites bar
- Settings backup: the file name includes the printer (its name, or its address), so backups of several printers can share one folder
- Settings > Backup & reset: "Back up all printers" saves every printer in your printer list to one file. Restore from file lists the printers in it and restores the ones you tick.
- Restore: "Layout on this device" brings back a layout saved under another device id, for example after reinstalling the app or in a new browser
- Spool card: the remaining weight stays current during a print, and the card matches the other cards

## 0.38.65

- The update window now recognizes Git file listings. A filename such as `test/stream_bus_errors.py` can appear in a successful update without triggering a failure badge.

## 0.38.64

- Printing settings: Print progress, Time left and ETA each use one source. For an older selection with several sources, Voyager keeps the last one selected.
- Selection controls: the highlight glides to the chosen option, including when you change direction or click again before it arrives.
- Custom controls: when two positions report the same printer value, only one is highlighted. Voyager remembers which matching command you last sent from the card.
- Console: in a pasted list of commands, click a line to edit it before Send all (Enter keeps it, Escape drops the change, an emptied line leaves the list)
- Bug fixes and improvements

## 0.38.63

- Reloading the page no longer flashes a red "Klipper disconnected" banner with Restart buttons while Voyager is still asking Moonraker what Klipper is doing; the top bar says Connecting meanwhile.

## 0.38.62

- Shake&Tune: the last test's result (Apply, Save to config) stays when you leave the page and come back, until Klipper restarts. Each input shaper graph keeps the shapers its test recommended, so picking an older graph brings its Apply and Save buttons back (graphs made before this version have none). Requested on Discord.
- Shake&Tune: the graph tabs and the test picker go together; picking one picks the other. Requested on Discord.

## 0.38.61

- Lightspeed: Voyager looks for the designer on the selected printer, starting with its configured address and then trying common web ports (80, 81, 4408 and others).
- Dashboard: layout backups retain the last five edits without nesting previous backups. Resetting the layout preserves the snapshot from before the reset.
- Settings backups: new exports include the shared layout. Undo after import also restores the device layouts affected by that import.
- Settings: if Moonraker cannot read the saved settings, Voyager keeps the current values and retries the read before saving.
- Config editor: edits made during a save stay marked as unsaved until their own upload completes.
- Print status: Klipper's reported layer takes precedence over estimates from the file. An estimated layer count no longer blocks a scheduled pause.

## 0.38.60

- Lightspeed (LED effects plugin for Klipper): when the printer has it, the lights it drives follow it. Their status tiles show the effect running, drawn live with the plugin's own effect engine (a breathing hotend breathes on the tile, a rainbow strip runs as a rainbow and the tile glows in its colour), WLED and ESP32 strips get tiles of their own, and the switch, the Devices card, the camera's light button and typed commands talk to Lightspeed instead of SET_LED, which it would paint over
- Lightspeed: clicking such a tile opens its effects, colours and speed, with Auto (back to the scene for the printer's state) and Turn off; the arrow on the tile opens the Lightspeed page
- PA Sensei and Lightspeed have their own coloured logos in the menu, Calibrations and Add card
- Lightspeed page: when the printer has Lightspeed, the menu has a Lightspeed entry under PA Sensei that shows the plugin's own page inside Voyager; the arrows on the tiles and the card open it too
- Lightspeed card (Add card): a bulb to turn it on and off (lit when on, faded when off), brightness, which scene shows (Auto follows the printer) and every strip with its effect, each opening the same pop-up
- Dashboard: a plugin's card (LED effects, Lightspeed, Spoolman, MMU, Timelapse, Phoenix, firmware retraction) is not shown while the printer does not have it, and comes back in its place when it is installed again; Add card shows built-in cards, plugins and custom cards side by side (under each other on a phone), each card with an icon
- Config editor: a Copy button on a [section]'s header line (the block under the mouse or the cursor, folded or not) copies the whole block; once a block's header scrolls out of view it stays at the top of the editor with its line number and Copy, click it to go back to the header (it lands a few lines down and flashes)
- Temperatures: a button in the card's header switches between Classic and Compact
- Console: with the newest line on top the command suggestions open below the input instead of being cut off above it (reported on Discord)

## 0.38.59

- Machine: Connected hardware (serial ports, USB devices, CAN boards and cameras, with the path or UUID to copy) is on the Machine page too, above Macro variables (asked for on Discord); on a wide card each device is one line in a table, on a narrow one it stays stacked
- Machine: every card on the page folds to its header with the chevron on the right, and stays folded in this browser
- Community contributions from @DubMonstaa (#26–#32): Smart can be picked again for Time left and ETA; switches for humidity and pressure on the sensor tiles (Settings > Dashboard > Temperatures); sharper tile labels in the Panel style; one Circle / Buttons button on a narrow Toolhead card so its header stays one row; the console keeps 2000 lines and loads the printer's last 1000 at start (the dashboard card shows the newest 300); RatOS's welcome message shows with its logo (only images from the printer itself, anything else stays text); a saved printer that is the page's own machine shows once in the printer lists (a Pi with two Moonraker instances keeps both)

## 0.38.58

- Community contributions from @DubMonstaa (#18–#24): automatic per-browser dashboard layouts with isolated storage and backup/restore; interface size in 5% steps and separate status tile size with live preview; richer Happy Hare MMU feedback, spool details and maintenance actions; automatic humidity/pressure readings; compact temperatures with min/max, target controls and small power percentages; correctly anchored popovers and tighter dashboard spacing. Circle/Buttons remains in the Toolhead header, and MMU confirmations recheck print state before sending commands.
- Colours: a shared picker for theme, cards, sensors, filament and LEDs, with Hex/HSL/RGB inputs, preset colours, old/new comparison and a supported-browser eyedropper. LED changes apply only on confirmation.
- Print estimates: reject travel and Z-hop samples when estimating layers, mark estimated layer numbers, and keep file-based time estimates independent of the displayed progress method. New installations default to Slicer estimates; existing choices are preserved and overrun estimates no longer stay at zero.
- Shake&Tune: Apply and Save to config take the damping ratio Shake&Tune estimated too (damping_ratio_x / _y, shown as ζ next to the result) (thanks to a Discord report)
- Shake&Tune: the test forms have the parameters of the current Shake&Tune: TRAVEL_SPEED on every test, ACCEL_CHIP, ACCEL_PER_HZ and MAX_SCALE where it takes them
- Temperature graph: pointing at the graph puts a dot on each line where the pointer's time crosses it, in the line's colour; on a line, that line stands out (the others dim, as when pointing at it in the legend), its reading shows under the dot and follows it without running off either side, and the crosshair turns bolder
- Temperature graph: Smoothing (Off, 15 s or 60 s) in the sensor menu, next to Line width, draws each line as the average around each point, so a sensor that wanders by half a degree draws a calm line; the values in the legend stay the readings as they are
- Temperature graph: after the tab was in the background or the computer slept, the last minutes no longer show old readings as jumps and zigzags; the graph reads its last 20 minutes anew from Moonraker when the tab shows again or the browser held its timer back
- Phone and tablet: tapping the console line (or any text field) no longer zooms the page in, and the page no longer opens zoomed in afterwards; text fields use 16 px on touch screens, pinch zoom still works

## 0.38.57

- Interface settings: the folded-down panel (picking a colour or the size) has an accent edge that glows and pulses a few times as it lands, and an accent Done button, so the move to the bottom is not missed
- Dashboard: the text on the cards is sharp at every interface size and window width; the cards sat on layers of their own, which Chrome drew blurry at some zoom levels (reported by Bassam)

## 0.38.56

- G-code Files: the table shows more of what the slicer wrote: filament weight and type in a chip of the filament colour, its text dark or light for contrast (and its length), object height, layer height, nozzle, slicer, extruder, bed and chamber temperatures, and the last print's duration; next to each file how often it printed to the end and how its last print ended (hover for when). Rows are slimmer, a long name scrolls sideways in its column, and the buttons stay at the right edge while the columns scroll
- Interface settings > General: date format and time format (browser, 24 h, 12 h); print progress by file position, G-code only, filament or slicer (M73); time left and ETA by Smart (as before) or the average of file, filament and slicer; Klipper restart method for Save & Restart (FIRMWARE_RESTART or RESTART)
- Lock screen: the clock can be large in the middle of the screen (Customize > Clock), with its size and opacity; while printing, progress, time left and ETA show under it in a size of their own
- Heightmap: the 3D view no longer offers Plotly's share button, which uploaded the mesh to Plotly Cloud
- Heightmap: View from front left, front right, back left or back right, for the 3D view and the 2D grid, kept for next time

## 0.38.55

- Interface settings: picking a colour (mode, background, theme colour, accent, accent strength) or the interface size folds the settings down to those rows at the bottom of the screen, without the dark backdrop, so the page behind shows the change; Done brings back all the settings
- Customize with Separate layout while printing: a line under the bar says which layout is being edited, the printing one in the heat colour (bar included), and Customize opens on the layout on screen (the printing one while a print runs)
- Phone layout: a card is taken off the phone with × and comes back through Add card (in Customize > Phone layout and on the phone), instead of the eye and Show hidden; the computer keeps all its cards
- Phone layout: Add card adds a card to the phone only (tagged "only on the phone"); it used to put it on the computer's dashboard too, out of sight under the phone editor
- Favorites: picking another macro from the list renames the button too (a name typed by hand stays)
- System Loads: Details sits under the tiles, so the four tiles keep equal widths
- Background: Darker with a theme colour (or Accent strength normal / strong) darkens only the page again; the cards, panels and grey text had turned lighter instead
- Gentler motion: buttons ease in and rise a little under the pointer and spring back after a press, switches land with a small bounce, a checkbox pops and its tick draws itself, the highlight of option groups slides to the picked option, dashboard tiles lift on hover; all of it off when the system asks for less motion

## 0.38.54

- Phoenix recovery uses the selected print record's nozzle temperature (Phoenix 0.4.10+), with an optional Heat nozzle button instead of repeated temperature entry.
- Clean and prime keeps existing heat and enables priming when the nozzle is ready; opening or changing steps does not start heating or extrusion.

## 0.38.53

- Console: RatOS messages show coloured, with their bold title, as in Mainsail, instead of raw HTML; http(s) links in console messages open in a new tab, their address shown on hover (thanks DubMonstaa, #17)
- Console: Copy and the search use the text a line shows, not its markup

## 0.38.52

- The footer links to oznlab.com, before Discord
- Top bar: clicking the hotend or bed temperature opens its target pop-up on any page (idea from Raidy)
- Target pop-up: Off and the material presets sit in even rows (2 + 2 rather than 3 + 1) on narrow windows
- Customize > Phone layout: with Separate layout while printing, the card list has the cards of both layouts (tagged "only while printing" / "only when idle"), so a card only on the print layout can be ordered and left out too
- Filament sensor tiles: a long reading stays on one line, cut with … (the whole text on hover), instead of spilling out of the tile

## 0.38.51

- Filament sensor tiles on Kalico: the sensor's settings (runout_distance, detection_length) no longer show as readings, the tile says enabled as on Klipper; while Kalico counts down to the pause after a runout, the tile and the Devices card show how far it got (runout: 12 / 50 mm) (thanks DubMonstaa, #16)
- Devices card: a filament sensor from a plugin (smart_filament_sensor) has no switch that does nothing anymore, and one that does not report filament shows Active instead of Empty
- Sounds: with Kalico's runout_distance the pause after a runout no longer plays the pause sound on top of the runout sound
- Machine: files and folders can be pinned to the top of their folder (bookmark button on the row, or right-click > Pin to top), printer.cfg for example; a pinned item keeps its pin when renamed

## 0.38.50

- Phone: the bottom bar's four pages and the order of the pages under More are set in Customize > Phone layout, by dragging, the same as on the phone
- Customize > Phone layout: bug fixes and improvements

## 0.38.49

- Customize > Phone: the top tiles are small tiles in the phone's own columns and order, with their reading; drag one onto another to change the order on the phone only, the eye leaves one out, Show hidden lists the ones left out
- Customize on a phone: dragging a top tile sets the phone's order, the computer keeps its own
- Customize > Phone: the phone preview uses the whole height of the page, the phone list is as wide as the model's name, and the Other size fields no longer push the reload button aside; the note under the phone stays on one line; the preview hides its scrollbars, so it lays out as wide as the phone

## 0.38.48

- Phone layout: Customize on a computer has a Phone tab with a live preview in a phone of your choice (iPhone, Galaxy, Pixel, Xiaomi, OnePlus, or Other with your own size); the mouse scrolls the preview by dragging, as a finger does. Beside it, the phone's cards and its top tiles (in groups) each have their own column: order the cards and leave cards and tiles out on the phone only; the computer keeps all of them. Cards left out stay off the drag list until Show hidden is pressed (idea from Raidy)
- Customize on a phone: the eye hides a card or a top tile on phones only, instead of removing it from the computer's dashboard too; hidden cards stay off the list there too until Show hidden
- Phone: the top tiles are smaller and lower, three in a row, so they no longer fill the first screen
- Phone: the console page's Errors, Hide temps, Copy and Clear buttons fit one row next to the search
- Health on a phone: the firmware note keeps its width, its button goes under it
- Macros card: buttons keep a readable size and the card scrolls by default; shrinking to fit is an option (idea from Raidy)
- The live demo moved to oznlab.com/voyager-ui

## 0.38.47

- Console: double click a sent command to put it back in the input, ready to edit and send again (idea from Raidy)
- Tooltips are readable in the light theme (the text was dark on the dark tip)
- Light theme: a bright accent (amber, cyan, green or a custom pick) is darkened as far as needed for white button labels and accent text to stay readable
- Light theme: green, amber and blue status text is a little darker so it reads on white and grey cards
- Scrollbars are easier to see, follow the theme in Firefox too, and turn high contrast when the system asks for more contrast
- Phone and tablet browsers colour their address bar like the page background
- Touch screens and the keyboard reach the buttons that only appeared on mouse hover: the file actions in config files, the copy button in the console, the older / newer buttons in the timelapse player
- The side menu no longer redraws itself four times a second while nothing runs
- A page left open while Voyager UI is updated or reinstalled loads itself again when a page or the changelog fails to load, instead of showing "The changelog could not be loaded."

## 0.38.46

- Speed & flow graph: zoom the time axis with the wheel (around the pointer, the values keep their scale), drag to move along it, double click or Live to go back. Sampled four times a second so a zoomed-in view has detail
- Theme colour follows the picked colour's brightness and more of its saturation: in the dark theme the pick is the page itself and every surface steps up from it, so a darker or lighter shade of the same colour gives a darker or lighter interface. The light theme stays light

## 0.38.45

- Footer: a Discord link next to GitHub
- Temperatures: the cooldown button is a snowflake
- Pop-up panels keep more room from the window's edge, also from a card on the right
- Reordering a list (macros, presets...): the row being dragged keeps its whole outline instead of being cut off at the list's edge

## 0.38.44

- Card headers: the title on the left, every button, reading and picker on the right, the same in every card
- Console, Temperatures and Temperature graph headers: icon buttons (hide temperature lines, copy, open; edit, presets, cooldown) with their name showing as soon as you point at them. Clear stays a word
- Pop-up panels (sensor list, presets...) stay inside the window, also from a card at the right edge, and can be dragged aside by any empty spot
- Dialogs can be dragged by their title bar, to see the card they change
- Command fields: after FAN=, LED=, PIN=, HEATER=, SENSOR=... the printer's own names are listed as you type, Tab writes the chosen one. In a slider control the value {v} is offered the same way

## 0.38.43

- Dashboard: cards with their own settings (Macros, Print controls, your own cards) have an edit button in the header all the time, not only in Customize
- Macros card settings: the card shows live next to the list while you edit it, and hidden macros stay out of the list until Show hidden, so the rest are quick to reorder
- Command button card: the command takes several lines, like a favorite button
- Bottom dock: Interface settings at the far end, after a divider
- Settings > Cameras: the picture fills its card, centred, without a black band
- Temperature graph: the time range is a clock button with a short menu, so the header stays on one line
- Dashboard: a card sliding up after the one above folds no longer leaves stale stripes behind for a moment

## 0.38.42

- New menu style Bottom dock: the pages on a floating shelf at the bottom of the window, the one you point at lifts a little and shows its name. The top bar is the print's: file, progress, layer, time left and ETA
- Top tabs: the icon above the name; the open page's tab joins the page panel, its icon in the accent
- History is no longer in the menu: its statistics head the G-code Files page, with a button to the full print history
- Appearance > Theme colour: one colour tints the whole interface (page, cards, panels, borders, grey text) in dark and light; Background: Darker still works with it
- Accent strength reworked: selected options (segments, toggled buttons) take the accent, lightly on Subtle. Normal and Strong lean the page, cards and panels a little to the accent instead of drawing coloured outlines around cards and tiles
- Settings: wider, every control starts on one line, and each tab is split into named groups (Theme, Size, Menu; Layout, Temperatures; Sound, Events...)
- Settings > Dashboard: the temperature graph right under its settings, so sensor and range changes show at once
- Settings > Cameras: the cameras as small cards with their live picture
- Settings > Presets: each preset in its own panel
- Settings > Sounds: moving the volume slider plays the sound at that volume
- Accent colours fit on one row

## 0.38.41

- Calibrations: Klipper's own input shaper result (without Shake&Tune) as a table per axis: every shaper it tried with frequency, vibrations left, smoothing and max_accel, the recommended one marked, and Apply on each row. The Input shaper tab also shows the last run from the console
- Files and Machine file list: upload a whole folder (keeps its subfolders), Move to… for one or many picked items, and drag rows onto a folder (or the up row) to move them. A move never overwrites a file with the same name
- G-code Files: pin files to the top of their folder (right-click > Pin to top)
- G-code Files: the search also finds files in other folders, listed under the table; click one to open its folder
- G-code Files: an empty job queue no longer takes a column
- Save Config asks first and lists what Klipper will write to printer.cfg (changed values, removed sections)
- Pause at layer: several layers at once, e.g. 50, 120, 200. The next one is armed after each pause
- Dashboard: new Speed & flow graph card, the toolhead speed and volumetric flow over the last five minutes
- Temperatures: sensors can be put in groups (Edit > Group); the card shows a heading over each group
- Heightmap: QGL or Z tilt button next to Calibrate, homing first when needed
- Webcam card: a light switch in the header when the printer has a light (output_pin, LED or neopixel named light, LED, lamp or chamber)
- History: filter by Spoolman spool
- Health > Maintenance: ready-made tasks in the new task dialog (HEPA filter, activated carbon, fans, PTFE tube)
- Alerts: filament runout has its own sound and toggle; the pause after a runout no longer plays a second sound
- Console: the macro dialog lines (action:prompt) are hidden from the log
- Top tabs: the open tab is lit a little at the top, so it stands out with the darker background too, and its curved feet no longer show small bumps (most visible in light mode)

## 0.38.40

- Menu style Top tabs: the pages as folder tabs along the top bar; the open page's tab opens into the page panel below. The tabs get smaller as the window narrows, down to one tab that lists every page. Printer settings and config files sit under More
- Console: newest line on top (Settings > Console). The input moves above the log and the newest line comes right under it (#15)
- Runout and other filament sensor tiles no longer show Kalico's settings (smart, always_fire_events) as readings (#16)
- Dashboard: the cards line up with the tiles and the favorites bar in every menu style
- Dashboard customizing: the print card and your own cards no longer react to clicks while arranging (Pause on the print card worked before)
- Files, config editor and Machine file list: a new file, folder, duplicate or rename can no longer overwrite a file that already has that name; the dialog says so and stays open
- G-code Files: renaming keeps the file's extension when you leave it out, the name field is ready to type over, and the right-click menu closes when the list scrolls
- Upload & Print and the Files page only upload printable files; anything else used to land in the folder unseen
- Escape closes only the topmost thing: a pop-up or suggestion list inside a dialog, or the search, no longer closes the settings or the dialog under it
- Dialog fields marked to take the typing get the focus when the dialog opens (rename, new folder)
- Heater target popup: long preset names wrap instead of running out of the box
- Timelapse player: closing it while a clip loads no longer throws an error; Ctrl+K no longer toggles playback
- G-code viewer: Follow print moves the nozzle along the toolpath, so it turns square corners instead of cutting across them

## 0.38.39

- Update manager: the System row lists the packages that can be updated (click to open) and the update dialog shows them too
- System update: when it stops because some packages need others removed (PackageKit's "Exit Failed"), a card explains it and gives the apt commands to run over SSH with a copy button, with the raw log under Details. Nothing is removed from the UI
- Print card and print bar: the text that macros send with M117 (heat soak, filament change...) shows under the file name while printing, and an empty M117 hides it again. A message too long for its place slides to its end and back instead of being cut (thanks @DubMonstaa, #14)

## 0.38.38

- G-code Files: dragging files from the computer over the list shows a large drop target with the folder they will go to
- G-code Files: right-click a file (or Shift+F10) for print, queue, preheat, viewer, edit, download, rename and delete; on a folder, open and rename. Files and folders can be renamed here now
- G-code viewer: the object boxes and names show only after pressing Exclude object in the corner (Esc or Cancel hides them again)
- G-code viewer: Follow print shows the model cut at the printer's place as soon as the file opens (it could show the whole model until the slider was moved), and follows smoothly: the model grows and the nozzle glides between the printer's reports
- Side menu: the setup group (printer settings, config files, interface settings) sits at the bottom, apart from the pages

## 0.38.37

- Interface size is kept per browser: a laptop at 90 % and a monitor at 100 % each remember their own
- Scrolling the console with the mouse scrolls only the console: reaching its end no longer starts scrolling the page
- A dismissed firmware notice stays dismissed when the boards come back in another order or only some of them
- Translations for the new texts of 0.38.34 and 0.38.35 (camera sound, notifier editing, shared values, heater baseline, firmware guidance, power flags) in all 13 languages

## 0.38.36

- Same as 0.38.35 (the tag went out without the changes, they are in 0.38.37)

## 0.38.35

- Health cards align by row, with heater rows and host gauges filling the available space
- Separate notification, attention and error sound categories with three distinct sounds each
- Sound selection previews immediately; incompatible saved choices fall back to the matching category
- Shared-settings buttons wrap without crowding the host label
- LED Effects can be added manually, with guidance when no effects are configured
- Footer version follows the application build version

## 0.38.34

- LED Effects card detection also checks Klipper config and plugin commands
- Machine files support a right-click menu for opening, editing, downloading, renaming and deleting
- Printer icon previews include Voyager and stay beside the selector
- Five smooth alert sound styles can be selected per event
- Phone notifications discover existing Telegram bots and notifier configs in shared config folders; edits preserve the original file and other settings, with a backup and concurrent-change check
- Camera noise reduction has a receive-only audio preview that reconnects after filter changes; Add camera has more spacing
- Shared-settings import/export labels explain exactly what is copied
- Health adds host gauges, clearer heater baseline explanations and visible maintenance progress rings
- Firmware guidance links to documentation instead of generating board-specific flash commands
- PA Sensei lifecycle messages stay grouped in the console across long operations

## 0.38.33

- Toolhead keeps its title, home/motor controls and Circle / Buttons selector on one row when space allows
- The demo G-code Viewer opens a real sliced PETG Benchy, with its embedded thumbnails and file metadata; demo assets stay out of printer installations
- README adds a screenshot tour, project background, community links and uninstall instructions

## 0.38.32

- Problem Solver lives in a compact expandable section below Guided calibrations, keeping the entire workflow in Calibrations and removing its separate sidebar entry
- Search, existing bookmarks and issue notifications open the embedded solver; folding the section preserves the current answers

## 0.38.31

- The top print status uses a subtle green tint while printing, yellow while paused and red after cancellation, independently of the accent colour

- Toolhead fits its motion controls to both available width and height, choosing the largest readable row or stacked layout; increasing height no longer introduces a scrollbar
- Jog rows support the configured number of steps, including five Z steps, without wrapping onto another row
- Narrow Toolhead headers use compact labelled icons and two rows; the fold control stays next to the title
- Circle / Buttons can be changed in Customize without enabling motion controls; Cancel restores the previous style

## 0.38.30

- Dashboard cards keep their saved positions while the grid and its controls scale together for smaller windows. Very narrow windows use the independent stacked layout; returning to a wider window restores the grid. Customize uses the same canvas, and resize never rewrites the saved layout
- Card header buttons wrap instead of being clipped; tiny cards scroll instead of shrinking controls to 35%
- Noise reduction does not modify unsupported camera stream configurations
- A folded card's title bar fits its width: the chip and the extras give way and the chevron to unfold it stays in view
- Settings > Cameras (was Webcams): with go2rtc sound, a noise reduction setting (off, light, normal, strong) writes the filter into go2rtc.yaml (the old file kept as go2rtc.yaml.bak) and restarts go2rtc
- Webcam is called Camera in the menu and on the dashboard

## 0.38.29

- Webcam sound: when go2rtc runs on the printer with a sound stream (found by itself in go2rtc.yaml), the webcam gets a round speaker button in its top right corner. Off in a newly opened browser and stays on through a reload of the page; on plays the sound over WebRTC, off closes the connection so the microphone stops. The volume slides out on hover (always shown while on with a touch screen) and is remembered in the browser
- Settings > Console: a preview console with sample lines shows the chosen look; nothing is sent

## 0.38.28

- Console: lines pasted together all go with one Enter (or Send all), in their order, the same as typing each one and pressing Enter; no more waiting for each to finish before the next is sent

## 0.38.27

- Console: several lines pasted at once are sent one after another, each when the one before has finished. They show as a list above the input with Send all, Stop after this one and Continue from here; Settings > Console can turn it off

## 0.38.26

- A soft shadow under the top bars once the page is scrolled, so the page reads as going under them instead of being cut off
- The large thumbnail preview opens over the thumbnail at any interface size (it could land in the middle of the page)
- G-code viewer: files with OrcaSlicer's spiral z-hop no longer look full of gaps between layers
- CI layout check no longer counts the viewer's own view cube faces as overlapping buttons

## 0.38.25

- G-code viewer: the first open no longer stops with "Cannot read properties of undefined (reading '0')" and an empty view
- G-code viewer keeps the render quality you picked instead of falling back to Low
- Copy buttons (console, commands, links) work when the printer is opened over plain http on its network address
- The favorites bar casts a soft shadow, so the page scrolling under it does not look cut off
- Fixed a dashboard error when LED effects were found for the first time

## 0.38.24

- Print card: the actual speed and used filament big, the requested speed and file total small beside them
- Temperature graph: a setpoint view that zooms in around the target
- Thumbnails open a large preview over the small one; History shows a picture icon for files with a thumbnail
- G-code viewer: own view cube, clicking a face centres the part and looks at it from that side; the first load no longer fails with "Cannot read properties of undefined"
- G-code viewer follows the print on its own when the open file is the one printing; the Follow print switch shows only then
- Console: copy button, a command and its replies as one block with a copy button on hover, text themes, command help on hover can be turned off, timestamps and line wrap switches
- Toolhead: thicker rings without the tick lines on the circle; the buttons style stacks for a square card (positions, axis rows, then the D-pad on the left and Z on the right)
- Favorites: editing keeps the buttons the same size, the others make room while dragging, and a size control makes the buttons smaller or bigger
- Config files: tighter rows, printer.cfg and moonraker.conf marked, a large drop target when dragging files in
- Drop a G-code file on Upload & Print to upload and print it
- History: bigger status icons, completed green, errors red, cancelled orange
- Update Manager lists OznLab items first; the System Loads card lost the extra line at the top
- Interface settings dialog is larger so each tab fits without scrolling
- Frame menu style: the favorites bar lines up with the status box

## 0.38.23

- Hotend PID tuning finds the part cooling fan when it is a [fan_generic] (Mainsail style multiple part fans); with several fans you pick which one
- Printers: Scan network finds the other printers on the same network to add with one click (a printer answers when its moonraker.conf allows this page in cors_domains)
- The printer list is kept on the printer too, so another browser opening it gets the same list

## 0.38.22

- Guided hotend PID tuning can set the part cooling fan speed and restore the previous speed afterward. The option is shown only when the printer has a part cooling fan.
- Shake&Tune graphs support multi-select deletion with confirmation and a 10-second Undo window. Replaced files are preserved. Only selected PNG graphs are deleted.
- Z jog buttons show unsigned step sizes, including with Invert Z enabled. Tooltips retain the actual signed movement.

## 0.38.21

- Menu style in Settings > Appearance: Classic (the menu under the top bar, as before and the default), Floating, Attached or Frame; the full height styles have the printer at the top and fold to icons
- The side menu gets smaller to fit a short window instead of scrolling
- Beside the full height menu, the favorites bar is a box lined up with the status box

## 0.38.20

- New side menu: a full height panel with the printer and its switcher at the top, the pages in Printer and Setup groups
- The menu collapses to a rail of icons (the button at its bottom); hovering an icon shows the page name
- Hovering a file thumbnail (Files, G-code viewer, recent files, queue, history, print bar) shows it large

## 0.38.19

- Files: a button on every file opens it in the G-code viewer
- G-code viewer: the file list moved to the side, under Objects, with search and small thumbnails

## 0.38.18

- New G-code viewer engine (the one Mainsail uses): solid, shaded extrusions coloured by feature, speed or extruder
- Play a file back at 1x to 20x: freshly drawn lines start light and cool down into their colour, the nozzle moves along
- Move through the file by position or by layer without redrawing the model; render quality from Low to Max; the camera frames the model
- Printer settings: Add field picks the section and the option from a searchable list
- Fixes: PID/MPC calibration for heater_generic heaters, a dismissed Klipper error coming back after a reconnect, a wrong error recorded during a Klipper restart, update notifications that stayed hidden after one was dismissed, failed Moonraker component notices that never cleared, Klipper init retrying only at first boot, History left on an empty page after a delete, Update buttons unlocking when Check was pressed during an update, the print error alert on page load, "1h 60m" in the heat-up time
- Translations for the texts that were only in Turkish

## 0.38.17

- Favorites accept pasted multi-line G-code scripts and run their commands in order.

## 0.38.16

- Update Manager shows updates and warnings first. Expand the up-to-date group to see versions and rollback controls.
- G-code Viewer draws solid extrusion paths with speed and flow colors, layer filtering, and a clickable orientation cube.
- Files adds a thumbnail grid, printer settings show values pending restart, and alerts can tell you when the bed is cool.
- Temperature history fills gaps from Moonraker after reconnecting. Printer connection checks, dashboard editing, and dialog keyboard navigation are clearer.
- Fixes file selection and deletion, pre-print checks, and Moonraker request handling.

## 0.38.15

- Narrow dashboard cards keep their header on one row: the header buttons turn into icons first, so the card keeps its room (also while customizing)
- Toolhead: the X, Y, Z boxes get thinner as the card narrows, leaving more room for the dial
- Narrow cards read better: temperature names no longer touch their values, Machine Limits values are not cut, graph time labels no longer overlap, file and queue details stay on one line

## 0.38.14

- Phoenix has a small tile above the dashboard with the same status (Ready, Recording, Interrupted print...); click it for Setup or the recovery window. The Phoenix card is still there to add, but no longer placed on the dashboard by itself

## 0.38.13

- Dismissed error notifications stay dismissed after a reload and on every browser; they come back only when the error happens again (the error stays listed on the Problem Solver page until marked solved)
- A bare "disconnected" is no longer kept as an error

## 0.38.12

- On a phone, Customize reorders the cards by dragging their grip; holding a card near the top or bottom edge scrolls the list
- On a phone, the Console card keeps its height instead of growing with every new line

## 0.38.11

- New Connected hardware card for the dashboard (Customize → Add card): serial ports with their by-id path, USB devices, cameras and CAN boards waiting for a UUID, each path or UUID copies with one click

## 0.38.10

- The Spoolman tile above the dashboard chooses the active spool: click it (it says Change on hover); the arrow in its corner opens Spoolman

## 0.38.9

- More dashboard cards narrow down to two columns and can be made square: Toolhead, Spoolman, Devices, Temperatures and others shrink to fit
- While customizing, the card buttons make room for the edit tools, which also get smaller on small cards

## 0.38.8

- Problem Solver now covers machine problems and Klipper errors too: describe the problem or paste an error message to find its guide
- Errors the printer runs into (Klipper stops, a print ends in an error, known console errors) are listed on the Problem Solver page and in notifications with a Solve button; marking one solved clears it
- Machine and Klipper guides use the printer's own data as evidence: host load and under-voltage, board link errors, board firmware age, the Z full step
- Result page columns line up

## 0.38.7

- Problem Solver, a new page under Calibrations: pick or search a print problem (ringing, stringing, first layer, layer shift, under-extrusion, corners, blobs, warping, elephant foot, overhangs), choose the print it happened on, answer a few questions and get the likely causes with what each is based on, the next test and one change to try
- The guide reads the file's slicer settings, the print history and the printer's current config, and keeps them apart
- Results of each try can be saved to follow what helped

## 0.38.6

- Without a print, the top bar says what the printer is doing: homing, heating with the temperature, a macro running, or busy
- Settings > Control shows only the move steps of the toolhead style in use

## 0.38.5

- Toolhead card has a circle jog style, as in Mainsail, and it is the new default: positions above a round pad with one ring per step and a Z strip next to it. Switch between Circle and Buttons on the card or in Settings > Control
- Circle rings have their own steps (1, 10, 50, 100 by default)
- The G-code viewer shows the nozzle at the toolhead position while the file prints, with a Show nozzle switch
- Lighter type across the interface, and the Health heaters panel no longer has an orange background

## 0.38.4

- Starting a print opens a start dialog with the thumbnail, print time, filament and a timelapse switch (when timelapse is installed)
- Reprints and pre-print warnings show in the same dialog

## 0.38.0

- E-STOP stays clickable while a dialog is open (calibrations, cancel, settings, search), and its label is easier to read
- Dashboard: the print bar steps aside when the print card is on the dashboard, so the print is not shown twice
- Phone: the print bar is one row with Pause and a menu for Cancel, Exclude and the rest; More opens the menu from the bottom
- Config editor on a phone: the code comes first and fills the screen, the buttons sit in one row, the file list below
- Config editor: comments are easier to read
- Calibrations: the command tabs have a heading under the guided calibrations, and empty parameters say "optional"
- Ctrl+K finds the guided calibrations (type "pid", "z offset", "mesh")
- Card titles are no longer cut short when the header buttons need room; tile names have more room in Customize
- History: the status column has a header
- Machine: the Update buttons are easier to read
- Error and warning messages are read out by screen readers

## 0.37.0

- Lock screen: show two cameras side by side, four in a 2 × 2 grid, or one at a time switching every few seconds (Customize > Cameras)
- Lock screen: the camera picture can be grey or in colour (Customize > Picture)
- Lock screen: E-STOP moved to the far left, away from Unlock

## 0.36.1

- Dashboard: in compact mode the Customize buttons of a card (title, colour, remove) fit inside its title bar

## 0.36.0

Suggested by ALEX-45 (issue #10):

- Macros card: the arrow next to a macro opens its parameters in a drop-down under the button, a click still runs it with the defaults
- Macros card: the tooltip shows the description: line of the macro, or a description of your own typed in the card options
- Every card can have a title and an icon of its own (Customize, tag button); custom cards can be duplicated
- More than one extruder: the Extruder card switches between T0, T1... (your T0/T1 macros, else ACTIVATE_EXTRUDER); the top bar, camera overlay and calibrations follow the active one, PID calibration has a step per hotend
- Console: after a command and a space its parameters are listed under the field (macros with their defaults and the common Klipper commands), Tab or a click adds the next one
- Controls card: a read scale for values read from the printer, a slider without a state keeps its last value, and the value can be typed in. The state field searches as you type
- Toolhead card: the header shows G90 / G91 and M82 / M83
- Print controls card: speed and flow can be stacked (card options)
- The page reloads itself after Voyager UI is updated
- GitHub link in the footer
- Input fields in the macro and controls cards stand out from the card

## 0.35.2

- Shake&Tune: when both axes are measured, Apply both and Save both set or write X and Y together, so one restart is enough
- Shake&Tune: a line under the results says what Apply (until Klipper restarts, to try it) and Save (into [input_shaper], stays) do

## 0.35.1

- Lock screen: Customize picks the camera behind the cards (or none) and a size from 80 to 175 %
- Lock screen: the heaters and their graph on the left, the other sensors on the right; when there are many cards they shrink together instead of covering the camera
- Lock screen: larger text and buttons, to be read from across the room

## 0.35.0

- Lock screen: while the controls are locked the page shows the first camera in grey behind the temperatures, the print and the toolhead position, made for a tablet next to the printer. Every temperature sensor is a card on the right, more cards go to the left when the right is full
- Lock screen: Customize picks which cards show (each sensor, a temperature graph, fans, speed and flow) and whether the camera is behind them. Unlock opens a large PIN pad when a PIN is set; E-STOP keeps working
- Update Manager: the roll back button sits left of the status, so Up to date and Update stay in one line

## 0.34.1

- G-code viewer: following the print shows the model printed down to the line being printed, the rest faded, and a cone where the nozzle is
- Macro variables: Machine shows the variables of every macro and changes them (SET_GCODE_VARIABLE, until Klipper restarts)
- Macros card: right click (long press on a phone) a macro for its parameters, its variables, or to open it in the config at its line
- History: the webcam picture at the end of each print, also a failed one, is kept with the job (Settings > Webcams turns it off)
- Update Manager: roll a component back to the version it had before its last update
- Config files open again where they were left, also after reloading the page
- Console page: search the output, and Errors shows only the error lines with the command before each
- Guided calibrations: axis twist compensation, with the paper test at each point
- Webcam settings: brightness, contrast, focus, exposure and the other controls the camera has, read from crowsnest.log
- Webcam page: progress, layer, time left and temperatures over the picture while printing, also in full screen
- Heaters left on: they can be turned off on their own a minute after the warning (Settings > Control)

## 0.33.4

- Console: Clear stays cleared after reloading the page, the old lines no longer come back

## 0.33.3

- LEDs: colour picker with a colour wheel, brightness and red / green / blue (and white) values, in the LED tile and in the Devices card (Suggested by Raidy)
- Spoolman tile: a long material name no longer pushes the weight out of the tile

## 0.33.0

- Temperature graph: point at a sensor in the legend to see it on its own; a click keeps it that way and fits the scale to that sensor, a second click shows all again
- The Temperatures card and the graph hide sensors separately (Edit in each, or Settings > Dashboard). The graph starts from what the card hides
- Temperature graph: the header stays on one line when zoomed in; Live is a play button now

## 0.32.2

- Toolhead, Extruder, System Loads, Live Z, Print controls, Machine Limits and Health shrink as a whole to fit when made small, instead of scrolling, and can be made much smaller than before. The toolhead keeps its D-pad and keeps everything on one line
- A card that shrinks to fit takes the largest size that still fits after its content rearranges, so no empty space is left below it

## 0.32.1

- Windows between 1100 and 1300 px wide: the top bar no longer pushes E-STOP and the page past the right edge; the hotend and bed temperatures, the queue count and the job picture give way first. Reported by Raidy
- The Klipper error banner keeps Restart and Firmware Restart whole on a narrow page, below the message when there is no room beside it. Reported by Raidy

## 0.32.0

- Config files: pick the folder the list shows (config, config_examples, docs, logs), and upload, make a new file or a new folder right above it. Right click a file (long press on a phone, or the menu at the end of its row) to rename, duplicate, download or delete it. Suggested by Raidy
- Webcams: put the cameras in an order in Settings > Webcams; the first one is what every card and page shows until another is picked. Suggested by Raidy
- Files: each part of the current path can be clicked to go back to that folder

## 0.31.3

- Exclude object: the object picked turns red on the map and the question sits beside the map instead of over it; pointing at a name in the list lights its object up on the map and the other way round. Suggested by Raidy
- Add card menu: long names wrap instead of making the menu scroll sideways

## 0.31.2

- Restore from file asks which parts to take: dashboard cards, favorites, presets, sensors, control, appearance, this printer's name and icon, everything else. Unticked parts keep what this printer has; the printer's own name and icon are unticked to begin with, so cards can move to another printer on their own. Suggested by Raidy
- After a restore the dashboard shows the restored cards at once
- Config files: an open file shows changes made outside the editor (SAVE_CONFIG, another UI, SSH) without reloading the page; with edits of your own it asks before replacing them. Suggested by Raidy
- A heater's target box takes typing as soon as it opens. Suggested by Raidy

## 0.31.1

- Print status: the values after speed and flow no longer jump sideways while those change
- Fan tiles: a temperature fan's temperature and target sit above the percentage instead of running past the tile

## 0.31.0

- Temperatures: each sensor has an icon for its kind (nozzle, bed, heater, fan, chip, thermometer) instead of a dot. Edit picks another icon and its colour; a fan icon turns while its fan runs
- Temperature graph: the area under each line is shaded in its colour (Edit turns it off)
- Extruder card holds everything about the filament like Mainsail's: flow, pressure advance, firmware retraction, extrude and retract, and what the chosen length and speed come out of the nozzle as. Flow and retraction stay out of it when their own cards are on the dashboard; Machine Limits keeps the speed factor
- Toolhead: the jog buttons use the whole width of the card, no empty strip on the right

## 0.30.1

- A printer switched off at the plug is noticed within seconds: the page greys out and shows it is reconnecting, instead of the last values. Suggested by Raidy
- Shake&Tune: Home all, hotend and bed temperatures and the webcam beside the tests, like the other calibration tabs. Suggested by Raidy
- Guided bed mesh: a rapid scan (eddy probes) shows its points and how many were probed when it is done. Suggested by Raidy
- Heaters left on: an idle_timeout that turns off only the hotend and bed no longer hides a chamber still heating
- Config backup: turning Auto off also drops a backup that was waiting to run

## 0.30.0

- New first dashboard laid out like Mainsail: print, webcam, toolhead, macros and limits on the left, temperatures, the graph and the console on the right. Phones get the same order. Saved layouts are not touched. Suggested by Raidy
- Favorites start from the printer's own macros (PRINT_START, LOAD_FILAMENT and the like) instead of a fixed list
- Temperatures: heaters first (hotends, bed, other heaters), then fans and sensors
- The pre-print check for a nozzle or max_temp mismatch says which config file and line hold the value, one click opens it. Suggested by Raidy
- Webcam editor shows a live preview while the URL is typed. Suggested by Raidy
- Calibrations: Home all, the homed state, hotend and bed temperatures and a webcam beside the steps. Suggested by Raidy
- Thumbnail card, and the print thumbnail opens full size. Suggested by Raidy
- LED effects card for klipper-led_effect: every effect as a button, lit while it runs, and stop all. Added by itself when effects are found. Suggested by Raidy
- Health: link to Esoterical's CAN bus guide under the flash steps
- Folded cards are just their title bar
- No scrollbar for a pixel or two of overflow (temperature graph and others)
- Top bar shows the hotend and bed temperature with their target and time to reach it. Suggested by Raidy
- Settings > Appearance > Background: Darker, a deeper background for the dark theme. Suggested by Raidy
- Top bar during a print: the job pill no longer overlaps on narrower screens

## 0.29.0

- Heaters show how long until they reach their target, on the tiles and in the temperature table. It learns how each heater behaves, and when a heater will not get there (a chamber warmed only by the bed) it says where it levels off
- Heaters left on with no print for 20 minutes get a reminder with Cooldown (Settings > Control; skipped when Klipper's idle_timeout turns them off sooner)
- Health: boards running firmware older than Klipper on the host are marked, with the commands to rebuild and flash each one (Katapult over CAN, USB or the Pi itself) ready to copy
- Machine > Config backup: back up the config folder to GitHub through Klipper-Backup, by hand or a minute after any config change, never during a print
- Temperature graph: print start, pause, resume, end and errors are marked on the timeline
- Report a problem (footer and Ctrl+K) opens a GitHub issue with the versions, Klipper state, browser and last console lines filled in
- The finish time of a file printed before uses its real time; the queue and Files list show times corrected by past prints
- Top bar: buttons in three groups with more room between them, a clearer Customize icon

## 0.28.1

- Printers dialog: pick an icon for each printer (Voyager, the bundled logos or your own image). The printer menu and the All printers page show them; a printer that is not open takes its icon over the next time it is opened. Suggested by Raidy
- The printer icon now also shows in Safari's tab, and its row in Settings > Appearance no longer runs over the description
- Power menu: Restart for the other services Moonraker manages, like KlipperScreen and crowsnest. Suggested by Raidy
- Guided bed mesh: the planned probe points, the probe moving over the bed and the path it took, also for a rapid scan that prints no per-point results. Suggested by Raidy
- Buttons visibly dip while pressed, on touch screens too. Suggested by Raidy
- Login: a saved login that Moonraker no longer accepts is dropped, so a trusted browser is not stuck on the login screen; the login screen says why it is shown and how to add trusted_clients
- Printers dialog fits a phone

## 0.28.0

- Pages that fill the window (console, config editor, webcam, heightmap, viewer, Shake&Tune) take their height from the real page area, so the print bar or the phone's bottom bar no longer pushes them off screen. On a phone the console keeps a usable height and the command list scrolls in its own card below
- Dashboard: the fold chevron sits at the end of each card header instead of floating over the header buttons. Narrow cards show icon-only header buttons and the temperature graph puts its ranges on their own row
- Add card and Restore menus fit the window and scroll inside
- System loads card: tiles are no longer cut off at the top of a short card; a narrow card shows them in two columns
- Update all: when Moonraker is still busy with an update check, the dialog says the update starts once that finishes instead of only "Waiting for Moonraker"
- Phone: card headers wrap their buttons onto a second row, the top tiles use the full width, top bar menus span the screen and close on Escape, history statistics and the maintenance task dialog fit
- Dialogs: a long file name as the title wraps, footer buttons wrap; the compact print pill drops the time left on narrow windows
- E-STOP and the folder-up button have an accessible name

## 0.27.0

- The running print has its own bar under the top bar: file, state, progress, layer / time left / ETA, pause, cancel, exclude, pause at next layer and the queue. The arrow on its right moves it up into the top bar as a compact pill with a ··· menu for the actions; the choice is remembered. The top bar itself is quieter while printing
- Dashboard: cards fold to their header with the chevron in the corner; the cards below move up (#9)
- Tabs card: several cards in one, each on its own tab, with the tab names and icons of your choice (#9)
- Controls card: sliders, switches and position rows that read their state from a printer object and send a command when moved, plus macros with input fields (#9)
- Macro buttons with parameters ask for them in a small form (#9)
- G-code viewer: colour by feature type (walls, infill, support, ...) or by speed, with a legend; click an object to exclude it
- Pause at a layer: pick a layer or the next one (SET_PAUSE_AT_LAYER / SET_PAUSE_NEXT_LAYER from the Mainsail or Fluidd client macros); the phone menu has Pause at next layer
- A Z offset changed with baby stepping during a print is offered for saving when the print ends
- Input shaper graphs: the PNGs written into the config folder by a gcode_shell_command show up on the Calibrations page, with the macro that makes them as a button
- Temperature graph: 1h, 6h and 24h ranges with a day of history kept in the browser; zoom with the wheel or a pinch, drag to go back in time, hover for the values at that moment
- Heightmap: compare the current mesh with a saved profile; removing a profile asks first
- Maintenance reminders can count metres of filament instead of print hours
- Machine page: a log viewer for klippy, moonraker and crowsnest logs (last part of the file, filter, problems only, follow); Moonraker users and the API key
- Webcam page: crowsnest camera settings (mode, device, resolution, fps, flags) edited as a form, saved with a backup and a crowsnest restart
- Phone: a bottom bar with Dashboard, Webcam, Console, Files and More instead of the hamburger menu
- Uploading a file that already exists asks: replace, keep both or cancel
- Safety: FORCE_MOVE, STEPPER_BUZZ, MANUAL_STEPPER and BED_SCREWS_ADJUST ask during a print; Cooldown is off while printing; reprinting from history asks; a failed backup stops a config write instead of writing anyway; removing the current printer from the fleet no longer breaks the page; pin outputs with a scale no longer get the raw value; the lock also stops the Mainsail/Fluidd sync from writing
- Fixes: an upload with an expired login is retried after the token refresh; reconnecting closes the old socket; notifier removal keeps the rest of moonraker.conf intact; Customize's Cancel, Undo and Reset work again; a card taken out of a tabs card comes back to the grid

## 0.26.3

- Webcams: a camera turned 90° or 270° with a flip shows the same way as in Mainsail; switching cameras no longer lets a late frame from the previous one show up, and a camera stuck on "Connecting" recovers; renaming a camera no longer deletes it; cameras are listed by name. Found and first fixed by Alain
- Macro group cards: Square, Wide or List buttons; a button without a name shows its macro name (#9)
- Buttons that run a macro with parameters show the parameters in the editor, and can ask for them when clicked (#9)
- Timelapse player: loop shows when it is on and is remembered, the downloaded part shows under the position bar with a Buffering note, and full screen (F) (#7)
- Timelapse page: no camera stays highlighted, rotate and mirror have their own Transform group, saved frame zips can be downloaded and deleted, settings keep a typed value when you click away (#7)
- Fixes: drag to reorder could keep going after the button was released, Try again did not reload an MJPEG camera, top bar menus did not close when their button was tapped again

## 0.26.2

- Macros card: Buttons or List view, drag the macros into your own order, and an optional name shown instead of the macro name (Customize, gear on the card) (#9)
- Macro group cards: Buttons or List view per card, buttons dragged into order in the editor (#9)
- New Print controls card with speed factor, flow and a 100% button. While it is on the dashboard, Machine Limits leaves speed and flow out (#9)
- Temperature presets can run G-code after the temperatures, synced with Mainsail's preset G-code (#9)
- A plain .3mf, or a .gcode.3mf on a printer whose firmware cannot read it, is no longer started
- Timelapse: clip previews show up, the park wait is in seconds, and settings and clips are read again after switching printers
- Phone: the print pill menu opens only on a phone and closes when the print ends

## 0.26.1

- Phone: while printing, the status pill in the top bar opens a menu with the file, progress, Pause, Exclude object, Job queue and Cancel. A ··· button on narrow screens holds Search, Upload & Print, Save Config, Customize dashboard, Interface settings and the power actions, which did not fit on the bar before

## 0.26.0

- Timelapse (moonraker-timelapse): a Timelapse entry on the Webcam page with the frames of the running print, how long the clip will be, Render now, the finished clips as a gallery with a player (speed, loop, frame stepping, save a still) and all the settings, including which camera records. A small Timelapse card for the dashboard
- Happy Hare: the filament path with the sensors, where the filament is and the bowden progress; a tool-to-gate map editor and the endless spool switch (Tool map button on the MMU card) (#8)
- `.gcode.3mf` files (OrcaSlicer "send as 3mf") show up as printable and open in the G-code viewer (#3)
- Update on a Moonraker older than 0.8 (stock QIDI) no longer fails with "Method not found" (#1)
- Fan tiles: the RPM sits above the percentage so the fan icon keeps its size (#2)
- Toolhead card: when it is narrow, the D-pad hides instead of making the card scroll (#4)
- Fields that send a value to the printer (targets, speed, flow, limits, PA, retraction) apply on Enter only; Esc, Tab or a click elsewhere drop what was typed (#6)
- New installs use port 1977 (the year Voyager 1 launched); an existing install keeps its port (#5)
- Guided calibrations: the message in the corner stays when Open is clicked; Measure again on the Health page says what it did; the demo stops counting layers when the print stops

## 0.25.6

- Guided calibrations: while one runs, the message in the corner stays until it ends, with the elapsed time, a progress bar and an Open button back to it. After E-STOP or a Klipper shutdown the dialog says a Firmware Restart is needed
- The print guard and the pre-print check open on top of a macro prompt instead of behind it
- Demo: E-STOP works like on a real printer, and the demo printer no longer has the OznLab Sensor

## 0.25.5

- Installer: the webcam addresses (/webcam/, /webcam2/ ...) now lead to the same cameras as in Mainsail or Fluidd. Before, with cameras that do not start at port 8080, they came out swapped, turned the wrong way, or one did not load. Run the install command again to update the nginx site; settings stay

## 0.25.4

- Shake&Tune: the graphs are read from `result_folder` in `[shaketune]` (when it is inside the config folder)
- Happy Hare: "Filament available in gate" switch in the gate editor

## 0.25.3

- Installer: only replaces or removes folders it installed itself, never a git clone or a folder of yours with the same name
- Installer: checks the download against the SHA256 published with the release
- Installer: adding your network to trusted_clients now defaults to no, and --uninstall takes out what it added
- Installer: a download cut off halfway through `curl | bash` runs nothing
- Writing shared settings into Mainsail's and Fluidd's settings is off until you turn it on in Settings > Mainsail / Fluidd (their values are still read once on first start)

## 0.25.2

- Guided calibrations: a long result wraps inside its tile instead of running over the edge

## 0.25.1

- Guided calibrations keep running when their dialog is closed or the page is left. The tile shows it is running, a message in the corner says so with an Open button, and another one says when it has finished. The result is kept on the tile
- The other calibrations can be opened while one runs; they can be started when it has finished

## 0.25.0

- Guided calibrations on the Calibrations page: PID, gantry leveling or Z tilt, bed screws, probe accuracy, Z offset (paper test), bed mesh and input shaper. Each one opens on its own and shows what the printer is doing while it runs (the hotend glowing, probe points landing on the bed, the toolhead shaking, the shapers it found). Nothing is written to the config until Save to config
- Config history: the History button in the config editor lists every earlier version of a file (copies made before each save and Klipper's SAVE_CONFIG copies) with the sections that changed. Compare with the current file, load it into the editor or restore it
- Lock button in the top bar: this browser can watch the printer but not control it (no moves, heating, printing, restarts or file changes), with an optional PIN. E-STOP keeps working
- Tablet mode (Settings > Appearance or Ctrl+K): bigger buttons, full screen, the screen stays on
- Webcam can float over the page: the button in the webcam card header lifts it into a small window you can drag and resize, it stays on screen on every page
- Undo for 10 seconds after deleting files, history jobs, saved printers and webcams
- Sounds & alerts: each event has its own sound (errors are the loudest), browser notifications while the tab is in the background, events read aloud
- Presets start with the temperatures of the active Spoolman spool
- The browser tab shows the print progress
- Accent strength now also colours the small tiles by kind (fans, heaters, lights, filament, spool) on Normal and Strong
- Webcams set to adaptive MJPEG fall back to the stream when there is no snapshot, and the error shows the address it tried
- The G-code viewer asks before loading a file over 50 MB
- Safer while printing: SAVE_CONFIG, restarts, homing, probing, motors off and bed mesh changes ask first from any button, the console, Ctrl+K or inside a macro. Cancel, Pause and Resume are never held up
- Fixes: temperature and number fields no longer send an old value when you only click in and out; the Z offset paper test cannot step into the bed; Printer settings write where Klipper reads the value; Ctrl+Shift+S in the config editor no longer restarts during a print; clicks while disconnected are not sent all at once when the connection comes back; macro values with # ; * or " are refused instead of being cut off; heater targets above max_temp get a clear message; Reprint asks first

## 0.24.1

- Interface size is 100 % by default. Auto made everything larger on screens wider than 1920 px; settings that still say Auto move to 100 % once (Auto can still be picked in Settings > Appearance)
- Temperatures: the eye button is now Edit. The editor shows a colour chip, a show/hide eye and up/down arrows for every sensor and fits all sensors without a scroll bar
- Temperatures: rows are separated by a line, and readings turn amber and then red as they get hotter
- System card: the tiles fill the card instead of leaving an empty column

## 0.24.0

- What's new: click the version at the bottom of the sidebar to see the changes of every release. It also opens once after an update
- Settings > Appearance > Accent strength: subtle (as before), normal or strong. Normal and strong carry the accent colour into card borders and headers
- Temperatures: the eye menu sets a colour and an order for every sensor (for example the nozzle above the bed). The card and the graph both follow it

## 0.23.4

- Homing, probing, leveling and calibration commands ask before they are sent while a print runs or is paused (Klipper runs them between the lines of the print, so the toolhead can dive into the part). Macros that call one of these are caught too
- Favorites and macro buttons whose command is one of these look locked during a print

## 0.23.3

- Console: hovering a command says what it does (G28, G90, M104 and the other standard G-codes are described, Klipper commands and macros show their help text)
- Restart and Firmware Restart go through Moonraker instead of the G-code queue, so they work while a long command (heater wait, calibration) is running. Also when typed in the console
- Live Z: the arrows follow Invert Z like the Toolhead card (with a moving bed, up lifts the bed closer to the nozzle); the tooltips say which way the gap changes

## 0.23.2

- Exclude object: excluding the last object that is still printing offers to cancel the print instead (otherwise Klipper keeps running the file without printing)
- Cancel print: when Klipper has not taken the cancel after a few seconds (usually because it is waiting for a heater), a warning says so and that E-STOP stops at once
- Moonraker with force_logins: the installer no longer calls it unsupported, the UI asks for a login

## 0.23.1

- Fixed: the printer menu and All printers did not show added or removed printers until the page was reloaded
- Manage printers: Test button next to each address (connected, needs a login or no answer); a printer can be saved either way. An IP address with fewer than four numbers gets a hint
- All printers: saved printers can be renamed, get a new address or be removed

## 0.23.0

- Check before printing: every way of starting a print first compares the file with the printer (material and remaining weight of the active Spoolman spool, nozzle size, temperatures, height, empty filament sensors) and asks when something does not fit. Without Spoolman or an active spool those checks are skipped. Can be turned off in Settings
- All printers: with more than one printer saved, the printer menu opens an overview with every printer's state, progress, temperatures and a camera snapshot
- Klipper errors explained in plain words, under the error banner and behind a ? on console error lines
- Health page: heaters are compared with their own first measurement (holding power, heat-up time, temperature swing)
- Calibrations: OznLab Sensor tab when the OznLab Sensor module is installed
- Calibrations: a needed parameter with a list (HEATER, CHIP) starts at its first choice; the not-homed hint checks Z too
- Upload & Print uploads first, then starts through the check
- Demo: three more printers (Voron 2.4, Ender 3 V2, Trident), each with its own hardware and state
- Security: a Spoolman spool colour goes into MMU commands only as a hex colour, the Spoolman link is used only when it is http(s), snapshot and file links open with noopener, status updates ignore **proto**

## 0.22.0

- Calibrations page with a tab for each kind of calibration the printer has: input shaper, PID (and MPC on Kalico), probe and Z, bed leveling, TMC autotune, and other calibration macros. Shows the results that matter (PID values, suggested shaper and max_accel, probe spread, leveling range) and offers SAVE_CONFIG when Klipper has values waiting
- Shake&Tune tab (when Klippain Shake&Tune is installed): run its tests with their parameters, see the suggested shaper, apply it right away or write it into [input_shaper] with a backup first, browse the graphs and compare two side by side

## 0.21.0

- Several printers from one UI: the arrow next to the printer name opens a printer list with nicknames and addresses. Also for a Moonraker on another port or machine (see README, Several printers)
- Dashboard: both resize corners snap to whole cells the same way and keep the minimum size; Webcam, Objects and Toolhead cards can be smaller
- Stepper driver temperatures are listed while the motors are off (shown as --)
- Favorites bar: hide button while editing; its setting moved to Settings > Appearance, which now comes right after Dashboard
- Interface size is Auto by default for new setups

## 0.20.6

- Card title bars on the Machine, Files and other pages scroll with the card, the content no longer slides behind them
- Compact cards apply to every page, not only the dashboard
- The sensor picker and presets pop-ups open above the side menu instead of being cut off

## 0.20.5

- Z offset buttons only in the Live Z card (it is added to dashboards that do not have it), the Toolhead card is smaller
- Cards have half the corner radius and a little more space between them
- Webcam cards show the camera name; Add card lists each camera
- Demo has an idle and a printing layout

## 0.20.4

- Update Manager: Update buttons use the accent colour when an update is available

## 0.20.3

- Update dialog lists the incoming commits, links to the changes on GitHub and asks to tick "I understand the risk" before updating

## 0.20.2

- Printer icon: the maker logos from Mainsail (Voron, VzBot, LDO, BTT and others) are in the list when Mainsail runs on the same host

## 0.20.1

- Printer icon is a dropdown: the Voyager mark, printer logos bundled in `src/img/logos` (drop a file there and it shows up), or your own image. Letters are gone

## 0.20.0

- Images in the config folder (Shake&Tune graphs and the like) open in a viewer, with previous/next through the folder
- Print Status card shows live speed, volumetric flow and the slicer time
- Printer icon for the browser tab and the top bar: letters on a colour or your own image (Settings > Appearance)

## 0.19.6

- Status tiles fill the row to the right before wrapping to a second row

## 0.19.5

- Heightmap 3D: no more stray lines under the bed, the wireframe shows only the probe grid (also in the Mesh view)

## 0.19.4

- Customize works on phones: side menu > Customize dashboard, then move cards up or down or remove them. The phone order is separate from the desktop layout

## 0.19.3

- Temperature graph: the line no longer jumps on the 10m and 20m ranges

## 0.19.2

- Far fewer colours. Buttons are plain everywhere except E-STOP and the main button of a dialog
- No status dot before Printing, the label turns red only when something is wrong
- Cards start without a colour (colours you picked stay), status tiles are neutral except a heater that is on
- Green "all good" chips, dots and icons are plain text now, warnings and errors keep their colour

## 0.19.1

- Calmer look: accent buttons are tinted instead of filled (only a dialog's main button stays filled), no accent stripe in the side menu
- Compact dashboard cards have a slimmer title bar and smaller header buttons

## 0.19.0

Changes from a long round of feedback.

- Dashboard: compact cards by default (less padding, thinner title bar, smaller gaps), can be turned off in Settings > Dashboard
- Dashboard: cards can be resized from the bottom-left corner too
- Dashboard: dragging a card near the page edge scrolls gently instead of jumping to the bottom
- New Live Z card: live X/Y/Z, Z offset and baby-step buttons, small enough for the print layout
- New Favorites card; the favorites bar can show everywhere, on the dashboard only or not at all
- Temperature cards: eye button to pick the shown sensors, line width for the graph
- TMC2240 driver temperatures show up as sensors
- Heightmap: colour palettes and a wireframe overlay (3D)
- Config editor: click the error/warning counter for a list that jumps to each line; Ctrl+click a [section] name opens its Klipper docs
- G-code files can be opened in the editor (up to 8 MB, not while that file prints)
- Fixed: retransmit counts on the Health page went negative after a Klipper restart
- Fixed: top tiles dragged in the wrong place with an interface scale other than 100%
- Fixed: Follow print in the G-code viewer did nothing
- Fixed: Toolhead card showed a scrollbar at its smallest size

## 0.18.4

- Console shows the colours Happy Hare prints (gate map, logo) instead of raw HTML
- Downloading a folder (for example a config backup) includes all sub-folders, also the ones that are symlinks like Happy Hare's mmu/base

## 0.18.3

- MMU card: set the filament of a gate or lane (material, colour, name, temperature, Spoolman spool). Happy Hare uses MMU_GATE_MAP, AFC uses SET_MATERIAL / SET_COLOR / SET_SPOOL_ID

## 0.18.2

- Health: the Power tile no longer says "throttled" when Moonraker cannot read the power state (it shows -- instead)

## 0.18.1

- New versions show up without pressing Check: the UI asks Moonraker to look for updates every 6 hours (not while printing). Can be turned off under Settings, General

## 0.18.0

- Icon picker for favorites and custom buttons: search by name or keyword, about 750 more icons (Lucide), and a colour per icon
- Webcam page: all cameras side by side when there is more than one
- Dashboard: the webcam card has a camera picker, and more webcam cards can be added (Customize, Add card, Another webcam), each showing its own camera

## 0.17.2

- Status tiles are narrower (at most 144 px) and clicking one no longer selects its name

## 0.17.1

- Status tiles are smaller and no longer stretch across the whole row
- Favorite buttons keep their own width instead of filling the bar when there are only a few

## 0.17.0

- Sliders (speed, flow, fans, output pins) show the value and fill while dragging, not only after release
- Cards that fit their content by shrinking no longer jump back to full size when something opens inside them (MMU gate menu)
- Heightmap: sliders next to the manual colour range and z axis fields
- Update Manager rows, the side menu hint and the update notification refresh on their own after an update
- Host throttling: only a current problem raises a notification, earlier events since boot are listed on the Health page

## 0.16.1

- Status tiles: while dragging, the target tile already slides into the dragged tile's slot, so the swap is visible before you let go

## 0.16.0

- Status tiles: dropping a tile on another now swaps the two, the rest stay where they were
- Heightmap: colour range and the 3D z axis can be set by hand (auto or a fixed ± value), kept in settings

## 0.15.1

- Sidebar footer shows when a new Voyager UI version is available; clicking it opens the Machine page at the update row
- Pages opened by deep link or reload no longer fail with "not connected" before the socket is up (Update Manager stuck on "Loading…")
- README: shorter, beginner-friendly install steps, update section with screenshot

## 0.15.0

Bug sweep over the whole code base. Fixed:

- Settings: a change made while Moonraker was unreachable, or right before a reload, is no longer thrown away by the next load from the database; a fresh Moonraker database is seeded from the browser copy instead of defaults; the carry-over from the old names can no longer overwrite newer settings
- Language and login token from the old names are picked up on the first load after the rename
- Klipper restart: init no longer runs twice at once (double subscribe, console wiped, temperature history loaded twice)
- A malformed link (`#/files/100%`) no longer leaves a blank page
- Update notifications are refreshed instead of piling up; the "heater reached" sound no longer plays on page load
- Dashboard: the print layout is no longer silently copied from the idle layout on the first print, cards hidden on the idle dashboard stay hidden while printing, window resizes no longer save settings, Customize from Ctrl+K has a working Undo / Cancel
- Console: scroll-to-bottom and the unseen counter keep working after 600 lines; screw tilt results pop up on a re-run
- Number fields: an emptied field no longer sends 0 (or 1%) to Klipper; the heater pop-up no longer turns the heater off on an empty Set, and the typed target is not carried over to the next heater
- Tiles: showing a device hidden from the old device list takes one click; the pop-up of tiles on the right opens to the left
- Esc closes only the topmost dialog; nested modals no longer close their parent
- File names with `#`, `%` or spaces work for downloads, thumbnails and nested config files
- Config editor: Ctrl+S saves the current text after coming back from another page (not the text from before), opening a second file while the first is loading no longer shows the wrong text under the wrong name, closing the last tab reopens printer.cfg, Klipper's own backups moved to backups/ show up in the Backups menu, backup names use local time and keep the folder, inline `#` comments in macros are no longer counted as Jinja, absolute includes are not flagged
- Installer: never removes a git checkout with the old name, handles `listen 0.0.0.0:8000` and IPv6 listen lines, `--port N` on an installed instance keeps N, uninstall completes when nginx is stopped; release_info.json names the asset so multi printer sections update too

## 0.14.7

- Coming back to the dashboard no longer reopens Customize after it was closed with Done
- Ctrl+K: hits inside files need the typed text to be in the line; the loose letter matching stays for macros and commands only

## 0.14.6

- Toolhead, extruder, limits and retraction cards: content is spread evenly under the header when the card is taller than needed, instead of sitting at the bottom

## 0.14.5

- Top tiles can be put anywhere, the grouping by kind only applies until you reorder them

## 0.14.4

- Top tiles: dragging is simpler and sturdier. The tile follows the pointer, the tile under it is outlined, on release it takes that slot and the group slides into place. Nothing moves while the pointer is down, which is what broke the drag in Opera / Chrome

## 0.14.3

- Interface size defaults to 100% (Auto is still there in Appearance)
- A long printer name slides back and forth in the top bar instead of being cut off; the DEMO badge is gone
- Customize: the Add card menu is no longer hidden behind the tiles
- Demo: realistic config files for the editor and Ctrl+K, a tidier tile strip, every card on the dashboard

## 0.14.2

- Live demo: `npm run build:demo` builds the UI with a fake Moonraker running in the page (simulated print, temperatures, console, files, config, MMU). Published on GitHub Pages from main. A DEMO badge sits next to the logo

## 0.14.1

- Security: the `?host=` parameter is honoured by the dev server only. A release build always talks to the host the page came from, so a crafted link can no longer point the UI (and its Moonraker token or login) at another server. Found with Anthropic's claude-code-security-review

## 0.14.0

- New name: Voyager UI, with the amber probe logo. Settings, favorites and layouts from the old names (oznlab_klipperui, carbon-ui) are carried over on first start; the installer removes the old nginx sites and update_manager entries and keeps the port
- Install folder is `~/voyager-ui`, the Moonraker update_manager section is `[update_manager voyager-ui]`

## 0.13.1

- Favorites star and the accent hairlines around the favorites bar and the tiles are gone; the extra spacing under the tiles stays

## 0.13.0

- Interface settings are a dialog now (gear in the top bar, or the side menu), with categories: General, Dashboard, Control, Presets, Console, Appearance, Sounds, Phone notifications, Webcams, Mainsail / Fluidd, Backup. The separate settings page is gone
- Control settings: jog speeds for XY and Z, step presets for the axis buttons, the arrow pad and Z-Offset, extrusion amount and speed presets. The toolhead and extruder cards use them
- Shared settings are mirrored into the Mainsail and Fluidd database when they change (printer name, language, jog and extrusion presets, temperature presets) and taken over from there on first start. Can be turned off, or imported again by hand
- Webcams can be added, edited and removed here; the list is Moonraker's, so it is the same in Mainsail and Fluidd
- Customize moved from the tiles row to the top bar, next to the settings gear
- Favorites bar has its own slightly lighter band, more room between the tiles and the cards
- A card that is only a little too small for its content shrinks the content (up to 25%) instead of showing a scrollbar

## 0.12.3

- Machine page shows the detailed system loads again (version, load, frequency, temperature, network bandwidth); the compact tiles stay on the dashboard card
- Health page: the summary header and status tiles are gone, open issues are listed in one line above the cards
- Config editor: search hits are tinted and underlined, the current hit gets a ring, the text stays readable
- Pop-ups (presets, notifications, power, add card) close on a tap outside, also on touch screens; pop-ups inside dashboard cards are no longer clipped by the card
- Phone layout: top bar keeps state and progress without overlapping, file tables scroll sideways instead of squashing names, tooltips no longer stick after a tap
- Search panel of the editor fully translated; several Turkish strings that were still English
- Activity indicator no longer stays on "loading" if a request never answers

## 0.12.2

- One look only (Panel), the Classic style is gone
- Calibration page removed. Probe paper tests, bed screws and screws tilt still open as dialogs when the command runs
- Fan, heater and light pop-ups on the top tiles open above the cards below

## 0.12.1

- Power devices from Moonraker ([power]: smart plugs, relays) in the power menu, on a dashboard card and in Ctrl+K. Turning one off while printing asks first, devices locked while printing cannot be switched
- Phone notifications: set up Telegram, Discord, ntfy, Pushover or any Apprise URL from Interface settings. Written to moonraker.conf after a backup, sent by Moonraker so they arrive with the browser closed. Optional webcam snapshot
- Esc closes dialogs

## 0.12.0

- Config editor rebuilt on CodeMirror: Klipper syntax colours (sections, options, pins, G-code and Jinja in macros), file tree, tabs, search and replace, go to line, folding of sections, comment toggle, suggestions for sections, options and G-code commands
- Config checks while typing: options outside a section, repeated options, missing include files, unbalanced `{% if %}` / `{% for %}` in macros, Klipper's deprecated option warnings and startup errors on the right line
- Compare the editor with the saved file or with any backup, and load a backup back into the editor
- Link to the Klipper documentation for the section under the cursor
- MMU card for Happy Hare and Box Turtle (AFC), added to the dashboard by itself when an MMU is found
- Moonraker login screen for printers with `force_logins` or outside `trusted_clients`
- Webcams: WebRTC (camera-streamer, go2rtc, MediaMTX), HLS, plain video and iframe next to MJPEG; a message with what to check when no picture arrives
- 14 languages: English, German, Spanish, French, Italian, Dutch, Polish, Portuguese (Brazil), Turkish, Russian, Ukrainian, Chinese (simplified), Japanese, Korean. Languages load on demand
- Automatic tests for the config checks and the translations
- License: GPL-3.0

## 0.11.0

- Health page reports only clear faults: sustained CAN retransmits, invalid bytes, TMC over temperature and shorts. Heater power guesses removed
- Ctrl+K asks for a second Enter before heating, moving or running a macro
- Ctrl+K can search inside .py, .sh and .txt files (can be turned off)
- QGL button on Voron 2.4, Z Tilt on printers with z_tilt, hidden otherwise
- Design: quieter favorites, accent colour only for actions, card colours follow meaning, top tiles grouped by kind with balanced rows, cards spread their content, clearer disabled buttons, better contrast, bigger touch targets, fewer monospace labels

## 0.10.x

- Installer: system check, finds every printer on the host, Moonraker port detection, free port per printer, trusted_clients check, webcam ports from crowsnest, rollback of nginx changes on failure
- Smart finish time learned from past prints
- Open on phone (QR code)
- Interface scales with the screen so a laptop shows the same layout as a 1920 px monitor

## 0.9.x

- Panel look: filling instrument tiles, wide numerals, coloured card name plates
- Scroll to bottom button in the console
- Drag and drop upload and multi select download / delete in the file managers

## 0.8.x

- Dashboard auto scroll while dragging cards
- Light theme, more icons, card colours, compact system loads
