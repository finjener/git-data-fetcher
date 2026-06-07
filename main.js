const { Plugin, Notice, PluginSettingTab, Setting } = require("obsidian");

const DEFAULT_SETTINGS = {
    githubToken: "",
    gitlabToken: "",
    forceUpdate: false
};

/**
 * Git Data Fetcher Plugin
 * Fetches repository and profile data from GitHub/GitLab APIs
 */
module.exports = class GitDataFetcherPlugin extends Plugin {
    async onload() {
        await this.loadSettings();

        // Add ribbon button for fetching data
        this.addRibbonIcon("cloud-download", "Fetch Git Data", async () => {
            await this.fetchDataForActiveNote();
        });

        // Add command for fetching data
        this.addCommand({
            id: "fetch-git-data",
            name: "Fetch Git data for current note",
            callback: async () => {
                await this.fetchDataForActiveNote();
            }
        });

        // Add command for fetching profile data specifically
        this.addCommand({
            id: "fetch-profile-data",
            name: "Fetch GitHub/GitLab profile data",
            callback: async () => {
                await this.fetchProfileData();
            }
        });

        // Add command for fetching repo data specifically
        this.addCommand({
            id: "fetch-repo-data",
            name: "Fetch repository data",
            callback: async () => {
                await this.fetchRepoData();
            }
        });

        // Settings tab
        this.addSettingTab(new GitDataFetcherSettingTab(this.app, this));

        console.log("Git Data Fetcher plugin loaded");
    }

    onunload() {
        console.log("Git Data Fetcher plugin unloaded");
    }

    async loadSettings() {
        this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    }

    async saveSettings() {
        await this.saveData(this.settings);
    }

    /**
     * Main entry point - detect type and fetch appropriate data
     */
    async fetchDataForActiveNote() {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile || activeFile.extension !== "md") {
            new Notice("No active markdown file");
            return;
        }

        const metadata = this.app.metadataCache.getFileCache(activeFile);
        const frontmatter = metadata?.frontmatter || {};

        // Detect type from frontmatter or URL pattern
        const type = frontmatter.type;
        const repoUrl = frontmatter.repo_url || frontmatter.url;

        if (!repoUrl) {
            new Notice("No repo_url or url found in frontmatter");
            return;
        }

        // Determine if it's a profile or repository
        const urlInfo = this.parseGitUrl(repoUrl);
        if (!urlInfo) {
            new Notice("Invalid GitHub/GitLab URL");
            return;
        }

        if (type === "git-profile" || urlInfo.isProfile) {
            await this.fetchProfileDataForNote(activeFile, urlInfo);
        } else {
            await this.fetchRepoDataForNote(activeFile, urlInfo);
        }
    }

    /**
     * Fetch profile data for the active note
     */
    async fetchProfileData() {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) {
            new Notice("No active file");
            return;
        }

        const metadata = this.app.metadataCache.getFileCache(activeFile);
        const frontmatter = metadata?.frontmatter || {};
        const url = frontmatter.url || frontmatter.repo_url;

        if (!url) {
            new Notice("No url found in frontmatter");
            return;
        }

        const urlInfo = this.parseGitUrl(url);
        if (!urlInfo) {
            new Notice("Invalid GitHub/GitLab URL");
            return;
        }

        await this.fetchProfileDataForNote(activeFile, urlInfo);
    }

    /**
     * Fetch repo data for the active note
     */
    async fetchRepoData() {
        const activeFile = this.app.workspace.getActiveFile();
        if (!activeFile) {
            new Notice("No active file");
            return;
        }

        const metadata = this.app.metadataCache.getFileCache(activeFile);
        const frontmatter = metadata?.frontmatter || {};
        const repoUrl = frontmatter.repo_url || frontmatter.url;

        if (!repoUrl) {
            new Notice("No repo_url found in frontmatter");
            return;
        }

        const urlInfo = this.parseGitUrl(repoUrl);
        if (!urlInfo) {
            new Notice("Invalid GitHub/GitLab URL");
            return;
        }

        await this.fetchRepoDataForNote(activeFile, urlInfo);
    }

    /**
     * Parse GitHub/GitLab URL to extract platform, owner, and repo
     */
    parseGitUrl(url) {
        if (!url) return null;

        // GitHub patterns
        const githubRepoMatch = url.match(/github\.com\/([^\/]+)\/([^\/\?#]+)/);
        const githubProfileMatch = url.match(/github\.com\/([^\/\?#]+)\/?$/);

        // GitLab patterns
        const gitlabRepoMatch = url.match(/gitlab\.com\/([^\/]+)\/([^\/\?#]+)/);
        const gitlabProfileMatch = url.match(/gitlab\.com\/([^\/\?#]+)\/?$/);

        if (githubRepoMatch && githubRepoMatch[2]) {
            return {
                platform: "github",
                owner: githubRepoMatch[1],
                repo: githubRepoMatch[2].replace(/\.git$/, ""),
                isProfile: false
            };
        }

        if (githubProfileMatch && !githubRepoMatch) {
            return {
                platform: "github",
                username: githubProfileMatch[1],
                isProfile: true
            };
        }

        if (gitlabRepoMatch && gitlabRepoMatch[2]) {
            return {
                platform: "gitlab",
                owner: gitlabRepoMatch[1],
                repo: gitlabRepoMatch[2].replace(/\.git$/, ""),
                isProfile: false
            };
        }

        if (gitlabProfileMatch && !gitlabRepoMatch) {
            return {
                platform: "gitlab",
                username: gitlabProfileMatch[1],
                isProfile: true
            };
        }

        return null;
    }

    /**
     * Fetch repository data and update note
     */
    async fetchRepoDataForNote(file, urlInfo) {
        new Notice(`Fetching ${urlInfo.platform} repository data...`);

        try {
            let data;
            if (urlInfo.platform === "github") {
                data = await this.fetchGitHubRepo(urlInfo.owner, urlInfo.repo);
            } else {
                data = await this.fetchGitLabRepo(urlInfo.owner, urlInfo.repo);
            }

            if (!data) {
                new Notice("Failed to fetch repository data");
                return;
            }

            // Map API response to our properties
            const properties = await this.mapRepoData(data, urlInfo.platform, file);
            await this.updateNoteFrontmatter(file, properties);

            new Notice(`✓ Repository data fetched successfully!`);
        } catch (error) {
            console.error("Error fetching repo data:", error);
            new Notice(`Error: ${error.message}`);
        }
    }

    /**
     * Fetch profile data and update note
     */
    async fetchProfileDataForNote(file, urlInfo) {
        const username = urlInfo.username || urlInfo.owner;
        new Notice(`Fetching ${urlInfo.platform} profile data for ${username}...`);

        try {
            let data;
            if (urlInfo.platform === "github") {
                data = await this.fetchGitHubUser(username);
            } else {
                data = await this.fetchGitLabUser(username);
            }

            if (!data) {
                new Notice("Failed to fetch profile data");
                return;
            }

            // Map API response to our properties
            const properties = this.mapProfileData(data, urlInfo.platform);
            await this.updateNoteFrontmatter(file, properties);

            new Notice(`✓ Profile data fetched successfully!`);
        } catch (error) {
            console.error("Error fetching profile data:", error);
            new Notice(`Error: ${error.message}`);
        }
    }

    /**
     * Fetch GitHub repository data
     */
    async fetchGitHubRepo(owner, repo) {
        const headers = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "Obsidian-Git-Data-Fetcher"
        };

        if (this.settings.githubToken) {
            headers["Authorization"] = `token ${this.settings.githubToken}`;
        }

        const response = await fetch(
            `https://api.github.com/repos/${owner}/${repo}`,
            { headers }
        );

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error("Repository not found");
            }
            if (response.status === 403) {
                throw new Error("Rate limit exceeded. Add a GitHub token in settings.");
            }
            throw new Error(`GitHub API error: ${response.status}`);
        }

        // Check rate limit
        const remaining = response.headers.get("X-RateLimit-Remaining");
        if (remaining && parseInt(remaining) < 10) {
            new Notice(`⚠️ GitHub API: ${remaining} requests remaining`);
        }

        return await response.json();
    }

    /**
     * Fetch GitHub user data
     */
    async fetchGitHubUser(username) {
        const headers = {
            "Accept": "application/vnd.github.v3+json",
            "User-Agent": "Obsidian-Git-Data-Fetcher"
        };

        if (this.settings.githubToken) {
            headers["Authorization"] = `token ${this.settings.githubToken}`;
        }

        const response = await fetch(
            `https://api.github.com/users/${username}`,
            { headers }
        );

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error("User not found");
            }
            throw new Error(`GitHub API error: ${response.status}`);
        }

        return await response.json();
    }

    /**
     * Fetch GitLab repository data
     */
    async fetchGitLabRepo(owner, repo) {
        const projectPath = encodeURIComponent(`${owner}/${repo}`);
        const headers = {
            "User-Agent": "Obsidian-Git-Data-Fetcher"
        };

        if (this.settings.gitlabToken) {
            headers["PRIVATE-TOKEN"] = this.settings.gitlabToken;
        }

        const response = await fetch(
            `https://gitlab.com/api/v4/projects/${projectPath}`,
            { headers }
        );

        if (!response.ok) {
            if (response.status === 404) {
                throw new Error("Repository not found");
            }
            throw new Error(`GitLab API error: ${response.status}`);
        }

        return await response.json();
    }

    /**
     * Fetch GitLab user data
     */
    async fetchGitLabUser(username) {
        const headers = {
            "User-Agent": "Obsidian-Git-Data-Fetcher"
        };

        if (this.settings.gitlabToken) {
            headers["PRIVATE-TOKEN"] = this.settings.gitlabToken;
        }

        const response = await fetch(
            `https://gitlab.com/api/v4/users?username=${username}`,
            { headers }
        );

        if (!response.ok) {
            throw new Error(`GitLab API error: ${response.status}`);
        }

        const users = await response.json();
        if (!users || users.length === 0) {
            throw new Error("User not found");
        }

        return users[0];
    }

    /**
     * Map repository API response to note properties
     */
    async mapRepoData(data, platform, file) {
        const now = new Date().toISOString();

        // Calculate README path based on file location and slug pattern
        const noteBasename = file.basename; // e.g., "Antigravity Kit"
        const noteSlug = this.generateSlug(noteBasename); // e.g., "antigravity-kit"
        const notePath = file.parent.path; // e.g., "05_Code/Git Repositories/Antigravity Kit"
        const repoFolder = `${noteSlug}_repository`;
        const localPath = `./${repoFolder}`;

        const readmeVariants = [
            "README.md", "readme.md", "Readme.md", "README", "readme",
            ".github/README.md", ".github/readme.md", ".github/Readme.md", ".github/README", ".github/readme"
        ];

        let chosenReadmeVariant = "README.md";
        for (const variant of readmeVariants) {
            const testPath = `${notePath}/${repoFolder}/${variant}`;
            const exists = await this.app.vault.adapter.exists(testPath);
            if (exists) {
                chosenReadmeVariant = variant;
                break;
            }
        }

        const readmeLink = `./${repoFolder}/${chosenReadmeVariant}`;
        const readmePath = `${notePath}/${repoFolder}/${chosenReadmeVariant.replace(/\.md$/, "")}`;

        if (platform === "github") {
            return {
                description: data.description || "",
                language: data.language || "",
                languages: data.language ? [data.language] : [],
                stars: data.stargazers_count,
                forks: data.forks_count,
                topics: data.topics || [],
                license: data.license?.spdx_id || "",
                author: data.owner?.login || "",
                default_branch: data.default_branch || "main",
                open_issues: data.open_issues_count,
                created_at: data.created_at,
                pushed_at: data.pushed_at,
                homepage: data.homepage || "",
                archived: data.archived || false,
                local_path: localPath,
                readme_link: readmeLink,
                readme: `[[${readmePath}]]`,
                last_fetched: now
            };
        } else {
            // GitLab
            return {
                description: data.description || "",
                stars: data.star_count,
                forks: data.forks_count,
                topics: data.tag_list || data.topics || [],
                license: data.license?.key || "",
                author: data.namespace?.name || "",
                default_branch: data.default_branch || "main",
                open_issues: data.open_issues_count,
                created_at: data.created_at,
                pushed_at: data.last_activity_at,
                homepage: data.web_url || "",
                archived: data.archived || false,
                local_path: localPath,
                readme_link: readmeLink,
                readme: `[[${readmePath}]]`,
                last_fetched: now
            };
        }
    }

    /**
     * Generate slug from note title (matching Vault Gardener behavior)
     */
    generateSlug(title) {
        // Transliterate Turkish/Cyrillic characters
        let slug = title
            .replace(/Ğ/g, 'G').replace(/ğ/g, 'g')
            .replace(/Ü/g, 'U').replace(/ü/g, 'u')
            .replace(/Ş/g, 'S').replace(/ş/g, 's')
            .replace(/İ/g, 'I').replace(/ı/g, 'i')
            .replace(/Ö/g, 'O').replace(/ö/g, 'o')
            .replace(/Ç/g, 'C').replace(/ç/g, 'c');

        // Cyrillic transliteration
        const cyrillicMap = {
            'А': 'A', 'а': 'a', 'Б': 'B', 'б': 'b', 'В': 'V', 'в': 'v', 'Г': 'G', 'г': 'g', 'Д': 'D', 'д': 'd',
            'Е': 'E', 'е': 'e', 'Ё': 'Yo', 'ё': 'yo', 'Ж': 'Zh', 'ж': 'zh', 'З': 'Z', 'з': 'z', 'И': 'I', 'и': 'i',
            'Й': 'Y', 'й': 'y', 'К': 'K', 'к': 'k', 'Л': 'L', 'л': 'l', 'М': 'M', 'м': 'm', 'Н': 'N', 'н': 'n',
            'О': 'O', 'о': 'o', 'П': 'P', 'п': 'p', 'Р': 'R', 'р': 'r', 'С': 'S', 'с': 's', 'Т': 'T', 'т': 't',
            'У': 'U', 'у': 'u', 'Ф': 'F', 'ф': 'f', 'Х': 'Kh', 'х': 'kh', 'Ц': 'Ts', 'ц': 'ts', 'Ч': 'Ch', 'ч': 'ch',
            'Ш': 'Sh', 'ш': 'sh', 'Щ': 'Shch', 'щ': 'shch', 'Ъ': '', 'ъ': '', 'Ы': 'Y', 'ы': 'y', 'Ь': '', 'ь': '',
            'Э': 'E', 'э': 'e', 'Ю': 'Yu', 'ю': 'yu', 'Я': 'Ya', 'я': 'ya'
        };

        slug = slug.split('').map(c => cyrillicMap[c] !== undefined ? cyrillicMap[c] : c).join('');

        // Convert spaces to hyphens, remove special characters, lowercase
        slug = slug
            .replace(/ /g, '-')
            .replace(/[^A-Za-z0-9_-]/g, '-')
            .toLowerCase();

        return slug;
    }

    /**
     * Map profile API response to note properties
     */
    mapProfileData(data, platform) {
        const now = new Date().toISOString();

        if (platform === "github") {
            return {
                name: data.name || "",
                username: data.login || "",
                bio: data.bio || "",
                avatar: data.avatar_url || "",
                location: data.location || "",
                company: data.company || "",
                website: data.blog || "",
                twitter: data.twitter_username || "",
                followers: data.followers,
                following: data.following,
                public_repos: data.public_repos,
                created_at: data.created_at,
                last_fetched: now
            };
        } else {
            // GitLab
            return {
                name: data.name || "",
                username: data.username || "",
                bio: data.bio || "",
                avatar: data.avatar_url || "",
                location: data.location || "",
                website: data.website_url || "",
                twitter: data.twitter || "",
                created_at: data.created_at,
                last_fetched: now
            };
        }
    }

    /**
     * Update note frontmatter with fetched properties
     */
    async updateNoteFrontmatter(file, properties) {
        const content = await this.app.vault.read(file);
        const metadata = this.app.metadataCache.getFileCache(file);
        const existingFrontmatter = metadata?.frontmatter || {};

        // Build new frontmatter, merging with existing
        const newFrontmatter = { ...existingFrontmatter };

        for (const [key, value] of Object.entries(properties)) {
            // Skip if value is empty/null and we don't want to overwrite
            if (value === null || value === undefined || value === "") {
                continue;
            }

            // Only update if force update is enabled OR field is empty
            if (this.settings.forceUpdate ||
                !existingFrontmatter[key] ||
                existingFrontmatter[key] === "" ||
                (Array.isArray(existingFrontmatter[key]) && existingFrontmatter[key].length === 0)) {
                newFrontmatter[key] = value;
            }
        }

        // Always update last_fetched
        newFrontmatter.last_fetched = properties.last_fetched;

        // Rebuild the file content with updated frontmatter
        let newContent = this.rebuildContent(content, newFrontmatter);

        // If this is a repo with README path, also update body content
        if (properties.readme) {
            // Replace placeholder patterns with actual README path
            newContent = newContent.replace(
                /!\[\[path\/to\/README\]\]/g,
                `![[${properties.readme.replace(/^\[\[|\]\]$/g, '')}|README]]`
            );
            // Also handle variations
            newContent = newContent.replace(
                /!\[\[.*_repository\/.*?README.*?\|README\]\]/gi,
                `![[${properties.readme.replace(/^\[\[|\]\]$/g, '')}|README]]`
            );
        }

        await this.app.vault.modify(file, newContent);
    }

    /**
     * Rebuild file content with new frontmatter
     */
    rebuildContent(content, frontmatter) {
        // Remove existing frontmatter
        const frontmatterRegex = /^---\n[\s\S]*?\n---\n?/;
        const bodyContent = content.replace(frontmatterRegex, "");

        // Build new frontmatter string
        const yamlLines = ["---"];

        for (const [key, value] of Object.entries(frontmatter)) {
            if (key === "position") continue; // Skip Obsidian internal property

            if (Array.isArray(value)) {
                if (value.length === 0) {
                    yamlLines.push(`${key}: []`);
                } else {
                    yamlLines.push(`${key}:`);
                    for (const item of value) {
                        yamlLines.push(`  - ${this.yamlEscape(item)}`);
                    }
                }
            } else if (typeof value === "object" && value !== null) {
                // Skip complex objects for now
                continue;
            } else if (typeof value === "boolean") {
                yamlLines.push(`${key}: ${value}`);
            } else if (typeof value === "number") {
                yamlLines.push(`${key}: ${value}`);
            } else if (value === null || value === undefined) {
                yamlLines.push(`${key}: `);
            } else {
                yamlLines.push(`${key}: ${this.yamlEscape(String(value))}`);
            }
        }

        yamlLines.push("---");

        return yamlLines.join("\n") + "\n" + bodyContent;
    }

    /**
     * Escape YAML values if needed
     */
    yamlEscape(value) {
        if (value === null || value === undefined) return "";
        const str = String(value);

        // Check if needs quoting
        if (str.includes(":") || str.includes("#") || str.includes("'") ||
            str.includes('"') || str.includes("\n") || str.startsWith("@") ||
            str.startsWith("[") || str.startsWith("{")) {
            return `"${str.replace(/"/g, '\\"')}"`;
        }

        return str;
    }
};

/**
 * Settings tab for Git Data Fetcher
 */
class GitDataFetcherSettingTab extends PluginSettingTab {
    constructor(app, plugin) {
        super(app, plugin);
        this.plugin = plugin;
    }

    display() {
        const { containerEl } = this;
        containerEl.empty();

        containerEl.createEl("h2", { text: "Git Data Fetcher Settings" });

        containerEl.createEl("p", {
            text: "Add API tokens for higher rate limits (optional)."
        });

        new Setting(containerEl)
            .setName("GitHub Personal Access Token")
            .setDesc("Get one from github.com/settings/tokens (no scopes needed for public repos)")
            .addText(text => text
                .setPlaceholder("ghp_xxxxxxxxxxxx")
                .setValue(this.plugin.settings.githubToken)
                .onChange(async (value) => {
                    this.plugin.settings.githubToken = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName("GitLab Personal Access Token")
            .setDesc("Get one from gitlab.com/-/profile/personal_access_tokens")
            .addText(text => text
                .setPlaceholder("glpat-xxxxxxxxxxxx")
                .setValue(this.plugin.settings.gitlabToken)
                .onChange(async (value) => {
                    this.plugin.settings.gitlabToken = value;
                    await this.plugin.saveSettings();
                }));

        new Setting(containerEl)
            .setName("Force update existing values")
            .setDesc("If enabled, fetched data will overwrite existing property values")
            .addToggle(toggle => toggle
                .setValue(this.plugin.settings.forceUpdate)
                .onChange(async (value) => {
                    this.plugin.settings.forceUpdate = value;
                    await this.plugin.saveSettings();
                }));

        containerEl.createEl("h3", { text: "Rate Limits" });
        containerEl.createEl("p", {
            text: "Without token: 60 requests/hour (GitHub). With token: 5,000 requests/hour."
        });
    }
}
