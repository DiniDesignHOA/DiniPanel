"""Constants for HausPanel."""

DOMAIN = "hauspanel"
VERSION = "1.42.0"
PANEL_URL = "hauspanel"
# The MobilePanel's internal name. It stays "iphonepanel" everywhere inside: the stored settings
# (hauspanel.settings.iphonepanel and every user's own copy), the panel field of the websocket
# commands, the device settings in the browser and the markers in HA's user data all hang on it, and
# none of that is worth a migration. Only the address people see has changed (#113).
PHONE_PANEL_URL = "iphonepanel"
# Where it is reached. The old address stays registered and forwards here.
PHONE_PANEL_PATH = "mobilepanel"
SECURITY_PANEL_URL = "securitypanel"
STATIC_URL = "/hauspanel_static"
STORAGE_KEY = "hauspanel.settings"
STORAGE_VERSION = 1
SIGNAL_SETTINGS_UPDATED = "hauspanel_settings_updated"
