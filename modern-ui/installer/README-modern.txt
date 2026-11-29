QLC+ Modern
===========

This is QLC+ 5 with the changes of the qlcplus-modern-ui project built in:

  * the modern web interface is part of the application. Start QLC+ and open

        http://localhost:9999/

    on the same computer, or http://<this computer's address>:9999/ from a phone or tablet on the same
    network. Nothing else has to be installed or started (no Node.js).
  * the web server is on by default. Its port (9999) carries the web pages and the websocket together.
  * the original pages are still there:

        http://localhost:9999/config       the original settings page (also linked from the modern Settings page)
        http://localhost:9999/simpleDesk   the original Simple Desk page
        http://localhost:9999/classic      the original Virtual Console page

  * the other changes of this build: per-widget mute / solo, the floor-control XY pad, DMX input priority modes,
    project backups and safe saving, the list of changes in every "unsaved changes" question, show editor
    improvements, and fixture definitions for the COB SPOT 80 and the MOVILED BEAM 150.

The first time QLC+ starts, Windows Firewall asks whether to allow it: allow it on private networks if other
devices should reach the web interface.

Where things are
----------------
  Web\modern-ui\    the files of the modern web interface. They are read from disk on every request, so
                    editing one and reloading the page is enough.
  Examples\         the example project (the stage setup), if it was installed.

To serve the modern interface from another folder (a working copy you are editing), set the environment
variable QLCPLUS_MODERN_UI to that folder before starting QLC+. Without an index.html in the folder, the
original page is served at / as in stock QLC+.

Your own data (projects, user fixtures, settings) is kept when QLC+ Modern is uninstalled.

License: Apache 2.0 (LICENSE-APACHE-2.0.txt).
