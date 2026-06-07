# Git Data Fetcher

Fetch repository and profile data from GitHub/GitLab APIs to auto-fill note properties.

## Features

- 🔄 **One-click fetch**: Click the ribbon button to fetch data for the active note
- 🔍 **Auto-detect**: Automatically detects if URL is a repo or profile
- 🐙 **GitHub support**: Repos + profiles, with optional token for higher rate limits
- 🦊 **GitLab support**: Repos + profiles
- ⏱️ **Timestamp tracking**: Stores `last_fetched` to track when data was updated
- ⚙️ **Smart merge**: Only fills empty properties (toggle to force update)

## Usage

### For Repositories

1. Create a note using the **Git Repository Template**
2. Add `repo_url: https://github.com/owner/repo` to frontmatter
3. Click the **cloud-download** ribbon button (or use Command Palette)
4. Properties are auto-filled: `stars`, `forks`, `language`, `description`, `topics`, etc.

### For Profiles

1. Create a note using the **Git Profile Template**
2. Add `url: https://github.com/username` to frontmatter
3. Add `type: git-profile` to frontmatter
4. Click the **cloud-download** ribbon button
5. Properties are auto-filled: `name`, `bio`, `followers`, `avatar`, etc.

## Commands

| Command | Description |
|---------|-------------|
| `Fetch Git data for current note` | Auto-detect and fetch repo or profile data |
| `Fetch repository data` | Fetch repo data specifically |
| `Fetch GitHub/GitLab profile data` | Fetch profile data specifically |

## Settings

- **GitHub Token**: Optional, increases rate limit from 60 to 5,000 requests/hour
- **GitLab Token**: Optional, required for private repos/profiles
- **Force update**: Overwrite existing values (default: only fill empty fields)

## Properties Fetched

### Repositories

`description`, `language`, `stars`, `forks`, `topics`, `license`, `author`, `default_branch`, `open_issues`, `created_at`, `pushed_at`, `homepage`, `archived`, `last_fetched`

### Profiles

`name`, `username`, `bio`, `avatar`, `location`, `company`, `website`, `twitter`, `followers`, `following`, `public_repos`, `created_at`, `last_fetched`


