import { test } from "node:test";
import assert from "node:assert/strict";
import { runtimeMentions } from "./runtimeMentions.js";

test("runtime tool mentions deduplicate and support multi-selection", () => {
    assert.deepEqual(runtimeMentions("@3D建模 @generate_3d_model @image_edit @pack_modeling 继续"), {
        requestedTools: ["generate_3d_model", "image_edit"],
        requestedCapabilities: ["modeling"],
    });
});

test("email and plugin mentions do not create runtime selections", () => {
    assert.deepEqual(runtimeMentions("mail user@team_name.com @GitHub"), {});
});
