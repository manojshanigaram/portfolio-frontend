const json = (statusCode, body) => ({
    statusCode,
    headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, s-maxage=600, stale-while-revalidate=300"
    },
    body: JSON.stringify(body)
});

const validHandle = value => typeof value === "string" && /^[a-zA-Z0-9_-]{1,39}$/.test(value);

async function fetchJson(url, label) {
    const response = await fetch(url, {
        headers: {
            "Accept": "application/json",
            "User-Agent": "ManojPortfolio-CodingStats"
        },
        signal: AbortSignal.timeout(10000)
    });

    if (!response.ok) {
        throw new Error(`${label} provider returned HTTP ${response.status}`);
    }

    return response.json();
}

async function getGitHub(username) {
    const [profile, repositories] = await Promise.all([
        fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`, "GitHub"),
        fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&per_page=100&sort=updated`, "GitHub")
    ]);

    return {
        username: profile.login,
        name: profile.name || profile.login,
        followers: profile.followers ?? 0,
        publicRepos: profile.public_repos ?? repositories.length,
        stars: repositories.reduce((total, repo) => total + (repo.stargazers_count || 0), 0),
        profileUrl: profile.html_url
    };
}

async function getLeetCode(username) {
    const data = await fetchJson(`https://leetcode-stats.tashif.codes/${encodeURIComponent(username)}`, "LeetCode");

    if (data.status && !["success", "OK"].includes(String(data.status).toLowerCase()) &&
        String(data.status).toLowerCase() !== "success") {
        throw new Error(data.message || "LeetCode profile could not be loaded");
    }

    return {
        username,
        totalSolved: data.totalSolved ?? data.total_solved ?? null,
        easySolved: data.easySolved ?? data.easy_solved ?? null,
        mediumSolved: data.mediumSolved ?? data.medium_solved ?? null,
        hardSolved: data.hardSolved ?? data.hard_solved ?? null,
        ranking: data.ranking ?? data.rank ?? null,
        acceptanceRate: data.acceptanceRate ?? data.acceptance_rate ?? null,
        profileUrl: `https://leetcode.com/u/${encodeURIComponent(username)}/`
    };
}

async function getCodeChef(username) {
    const data = await fetchJson(`https://codechef-stats.tashif.codes/profile/${encodeURIComponent(username)}`, "CodeChef");

    return {
        username: data.userName || data.username || username,
        rating: data.rating ?? null,
        stars: data.stars ?? null,
        globalRank: data.globalRank ?? data.global_rank ?? null,
        countryRank: data.countryRank ?? data.country_rank ?? null,
        contestsParticipated: data.contestsParticipated ?? data.contests_participated ?? null,
        profileUrl: `https://www.codechef.com/users/${encodeURIComponent(username)}`
    };
}

exports.handler = async () => {
    const githubUsername = process.env.GITHUB_USERNAME || "manojshanigaram";
    const leetcodeUsername = process.env.LEETCODE_USERNAME || "";
    const codechefUsername = process.env.CODECHEF_USERNAME || "";

    const tasks = {
        github: validHandle(githubUsername)
            ? getGitHub(githubUsername)
            : Promise.reject(new Error("Set a valid GITHUB_USERNAME in Netlify environment variables.")),
        leetcode: validHandle(leetcodeUsername)
            ? getLeetCode(leetcodeUsername)
            : Promise.reject(new Error("Set LEETCODE_USERNAME in Netlify environment variables.")),
        codechef: validHandle(codechefUsername)
            ? getCodeChef(codechefUsername)
            : Promise.reject(new Error("Set CODECHEF_USERNAME in Netlify environment variables."))
    };

    const entries = await Promise.all(Object.entries(tasks).map(async ([platform, task]) => {
        try {
            return [platform, { ok: true, data: await task }];
        } catch (error) {
            return [platform, {
                ok: false,
                error: error.name === "TimeoutError" ? "The stats provider timed out. Try again later." : error.message
            }];
        }
    }));

    return json(200, {
        updatedAt: new Date().toISOString(),
        platforms: Object.fromEntries(entries)
    });
};
