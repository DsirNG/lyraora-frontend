const accountName = "lyraora-web";
export function clientTarget(env) {
    const required = {
        CF_PAGES_ACCOUNT_NAME: accountName,
        CF_PAGES_PROJECT: "lyraora-web",
        CF_PAGES_BRANCH: "main",
    };
    for (const [key, value] of Object.entries(required)) {
        if (env[key] && env[key] !== value)
            throw new Error("Conflicting deployment setting: " + key);
    }
    return {
        accountName,
        projectName: required.CF_PAGES_PROJECT,
        branch: required.CF_PAGES_BRANCH,
    };
}

export function accountIdFor(accounts, env) {
    const matches = accounts.filter((account) => account.name === accountName);
    if (matches.length !== 1 || !matches[0].id)
        throw new Error("Expected exactly one lyraora-web account");
    const id = matches[0].id;
    for (const key of ["CLOUDFLARE_ACCOUNT_ID", "CF_ACCOUNT_ID"]) {
        if (env[key] && env[key] !== id)
            throw new Error("Conflicting deployment setting: " + key);
    }
    return id;
}
