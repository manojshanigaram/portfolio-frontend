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
        signal: AbortSignal.timeout(12000)
    });

    if (!response.ok) {
        throw new Error(`${label} provider returned HTTP ${response.status}`);
    }

    return response.json();
}

function unwrapProvider(payload, label) {
    const status = String(payload?.status || "").toLowerCase();
    if (status && !["success", "ok"].includes(status)) {
        throw new Error(payload.message || `${label} profile could not be loaded`);
    }

    return payload?.data && typeof payload.data === "object"
        ? payload.data
        : payload;
}

const firstValue = (...values) => values.find(value =>
    value !== null && value !== undefined && value !== ""
) ?? null;

async function getGitHub(username) {
    const [profile, repositories] = await Promise.all([
        fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}`, "GitHub"),
        fetchJson(`https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&per_page=100&sort=updated`, "GitHub")
    ]);

    if (!Array.isArray(repositories)) {
        throw new Error("GitHub returned an unexpected repositories response.");
    }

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
    const payload = await fetchJson(
        `https://leetcode-stats.tashif.codes/${encodeURIComponent(username)}`,
        "LeetCode"
    );
    const stats = unwrapProvider(payload, "LeetCode");

    // The provider wraps canonical fields in data and retains legacy fields at the response root.
    return {
        username: payload.username || username,
        totalSolved: firstValue(payload.totalSolved, stats.totalSolved, stats.total_solved),
        easySolved: firstValue(payload.easySolved, stats.easySolved, stats.easy_solved),
        mediumSolved: firstValue(payload.mediumSolved, stats.mediumSolved, stats.medium_solved),
        hardSolved: firstValue(payload.hardSolved, stats.hardSolved, stats.hard_solved),
        ranking: firstValue(payload.ranking, stats.ranking, stats.globalRanking, stats.rank),
        acceptanceRate: firstValue(payload.acceptanceRate, stats.acceptanceRate, stats.acceptance_rate),
        profileUrl: `https://leetcode.com/u/${encodeURIComponent(username)}/`
    };
}

async function getCodeChef(username) {
    // The current API uses a shared status/platform/username/data response envelope.
    const [profilePayload, ratingPayload, contestsPayload] = await Promise.all([
        fetchJson(`https://codechef-stats.tashif.codes/${encodeURIComponent(username)}/profile`, "CodeChef"),
        fetchJson(`https://codechef-stats.tashif.codes/${encodeURIComponent(username)}/rating`, "CodeChef"),
        fetchJson(`https://codechef-stats.tashif.codes/${encodeURIComponent(username)}/contests`, "CodeChef")
    ]);

    const profile = unwrapProvider(profilePayload, "CodeChef");
    const rating = unwrapProvider(ratingPayload, "CodeChef");
    const contests = unwrapProvider(contestsPayload, "CodeChef");
    const history = firstValue(
        Array.isArray(contests) ? contests : null,
        Array.isArray(contests.history) ? contests.history : null,
        Array.isArray(contests.contests) ? contests.contests : null,
        Array.isArray(rating.history) ? rating.history : null
    );

    return {
        username: profilePayload.username || ratingPayload.username || username,
        // The canonical /rating endpoint returns { current, max, history }.
        // Older aliases may expose currentRating/highestRating, so retain fallbacks.
        rating: firstValue(rating.current, rating.currentRating, rating.rating, rating.current_rating, profile.currentRating, profile.rating),
        highestRating: firstValue(rating.max, rating.highestRating, rating.highest_rating, profile.highestRating),
        stars: firstValue(profile.stars, contests.rank, profile.rank),
        globalRank: firstValue(contests.globalRanking, contests.globalRank, contests.global_rank),
        countryRank: firstValue(contests.countryRanking, contests.countryRank, contests.country_rank),
        contestsParticipated: history ? history.length : firstValue(contests.totalContests, contests.contestsParticipated),
        profileUrl: `https://www.codechef.com/users/${encodeURIComponent(username)}`
    };
}

exports.handler = async () => {
    const githubUsername = process.env.GITHUB_USERNAME || "manojshanigaram";
    const leetcodeUsername = process.env.LEETCODE_USERNAME || "manoj_shanigaram";
    const codechefUsername = process.env.CODECHEF_USERNAME || "its_manu1112";

    const tasks = {
        github: validHandle(githubUsername)
            ? getGitHub(githubUsername)
            : Promise.reject(new Error("Set a valid GITHUB_USERNAME in Netlify environment variables.")),
        leetcode: validHandle(leetcodeUsername)
            ? getLeetCode(leetcodeUsername)
            : Promise.reject(new Error("Set a valid LEETCODE_USERNAME in Netlify environment variables.")),
        codechef: validHandle(codechefUsername)
            ? getCodeChef(codechefUsername)
            : Promise.reject(new Error("Set a valid CODECHEF_USERNAME in Netlify environment variables."))
    };

    const entries = await Promise.all(Object.entries(tasks).map(async ([platform, task]) => {
        try {
            return [platform, { ok: true, data: await task }];
        } catch (error) {
            return [platform, {
                ok: false,
                error: error.name === "TimeoutError"
                    ? "The stats provider timed out. Try again later."
                    : error.message
            }];
        }
    }));

    return json(200, {
        updatedAt: new Date().toISOString(),
        platforms: Object.fromEntries(entries)
    });
};
