// Only platform public keys are accepted. Never forward client headers or arbitrary URLs.
export async function onRequestGet({ request }) {
    const key = new URL(request.url).pathname.slice("/media-original/".length);
    if (
        !/^\d+\/\d{4}\/\d{2}\/[a-f0-9-]{36}\.(?:png|jpe?g|gif|webp|avif|bmp|tiff)$/i.test(
            key,
        )
    )
        return new Response(null, { status: 404 });
    const options = { redirect: "manual", signal: AbortSignal.timeout(45000) };
    let result = await fetch(
        "https://api.xiaodongding.dpdns.org/api/public/blog/media/" +
            key +
            "?download=1",
        options,
    );
    if (result.status === 302) {
        const target = new URL(result.headers.get("location"));
        await result.body?.cancel();
        const allowedOss =
            target.origin === "https://dinqor.oss-cn-beijing.aliyuncs.com" &&
            target.pathname.startsWith("/photos/");
        const allowedLocal =
            target.origin === "https://api-ppt.dsircity.top" &&
            target.pathname.startsWith("/v1/local-media/");
        if (
            (!allowedOss && !allowedLocal) ||
            target.username ||
            target.password
        )
            return new Response(null, { status: 502 });
        result = await fetch(target, options);
    }
    const type = result.headers.get("content-type")?.split(";")[0] || "";
    if (
        result.status !== 200 ||
        !/^image\/(png|jpe?g|gif|webp|avif|bmp|tiff)$/i.test(type)
    ) {
        await result.body?.cancel();
        return new Response(null, {
            status: result.status === 404 ? 404 : 502,
        });
    }
    return new Response(result.body, {
        headers: {
            "Content-Type": type,
            "Content-Disposition":
                'attachment; filename="' + key.split("/").pop() + '"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    });
}
