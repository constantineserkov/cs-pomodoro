# CS Pomodoro v0.2.0

Second public preview of CS Pomodoro for Windows and Linux.

## What's New

- Reworked the central 3D timer into a particle planet with moving particle rings
- Added Animated and Optimized visual modes
- Optimized mode now disables the 3D canvas entirely for lower resource use
- Removed the Stop control to keep the timer actions focused on start/resume, reset, and skip
- Removed duplicate phase text above the timer
- Added keyboard return to the timer with Escape
- Added background-click return from Projects, Stats, and Settings without visible hover effects
- Added Ctrl +, Ctrl -, and Ctrl 0 UI scaling
- Added a confirmation warning before clearing session history
- Fixed the CS Pomodoro title link so it opens the project repository from the desktop app
- Improved narrow-window and mobile layout behavior
- Disabled normal text selection in the app while keeping form fields selectable
- Added GitHub release builds for Linux AppImage and DEB packages

## Download

Download the installer for your operating system from this release's assets and run it.

Windows users should use the NSIS setup executable for the simplest installation. The MSI is also available for users who prefer Windows Installer packages.

Linux users can use the AppImage for a portable app or the DEB package on Debian/Ubuntu-based distributions.

Windows may show a SmartScreen warning and Linux package managers may show trust warnings until the app is code-signed. This build is unsigned.

## Known Limitations

- Projects are visible as a Stage 2 area but are not fully implemented yet.
- Light Gold theme is planned for a later release.
- Desktop notifications, tray mode, custom alarm imports, and import/export are planned for later releases.
