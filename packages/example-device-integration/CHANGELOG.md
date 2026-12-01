# Changelog

All notable changes to this package are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- The manifest key is `dominevo`; `dominevo.requires.server` is `>=0.1.31` and the `@dominevo/types` peer is `>=0.1.21`. The build is self-contained (types bundled and tree-shaken), and `BaseAddon` comes from `@dominevo/types/addon`. Instance descriptions declare `kinds`.
### Added

- First version: a `devices` integration over a simulated cloud account (typed instance record with a keychain password, discovery and adoption, a Gateway device beside its sensors, per-device settings, and a `device-removal-hook` driven by tombstones).
