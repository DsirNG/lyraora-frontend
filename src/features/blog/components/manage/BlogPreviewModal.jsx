import { useEffect, useState } from "react";
import { CloudUpload, FilePenLine } from "lucide-react";
import Drawer from "@shared/ui/overlays/Drawer";
import Button from "@shared/ui/primitives/Button";
import { useTranslation } from "react-i18next";
import { useToast } from "@shared/hooks/useToast";
import { blogService } from "../../services/blogService";
import BlogMarkdown from "../BlogMarkdown";
import WechatMpPreview, { PreviewStyleSwitch } from "../WechatMpPreview";
import PictureStylePreview, {
    extractMarkdownImages,
} from "../PictureStylePreview";
import PageSkeleton from "@shared/ui/feedback/PageSkeleton";

const BlogPreviewModal = ({ postId, onClose, onEdit, onSync }) => {
    const { t } = useTranslation();
    const toast = useToast();
    const [post, setPost] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [previewStyle, setPreviewStyle] = useState("web");
    const [settingCover, setSettingCover] = useState(false);

    useEffect(() => {
        if (!postId) return undefined;
        const controller = new AbortController();
        setPost(null);
        setLoading(true);
        setError(false);
        blogService
            .getMyBlogById(postId, { signal: controller.signal })
            .then((data) => {
                if (controller.signal.aborted) return;
                setPost(data);
                const imgCount =
                    Array.isArray(data?.images) && data.images.length > 0
                        ? data.images.length
                        : extractMarkdownImages(data?.content || "").length;
                if (data?.postType === "article") {
                    setPreviewStyle("web");
                } else if (data?.postType === "picture" || imgCount >= 6) {
                    setPreviewStyle("picture");
                } else {
                    setPreviewStyle("web");
                }
            })
            .catch(() => {
                if (!controller.signal.aborted) setError(true);
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [postId]);

    const handleSetCover = async (imageUrl) => {
        if (!post?.id || !imageUrl || settingCover) return;
        setSettingCover(true);
        try {
            await blogService.updateBlog(post.id, { coverImage: imageUrl });
            setPost((prev) => (prev ? { ...prev, coverImage: imageUrl } : prev));
            toast.success(t("blog.picturePreview.setCoverSuccess"));
        } catch {
            toast.error(t("blog.picturePreview.setCoverFailed"));
        } finally {
            setSettingCover(false);
        }
    };

    if (!postId) return null;

    return (
        <Drawer
            isOpen
            onClose={onClose}
            title={post?.title || t("profile.blogManage.preview")}
            description={post?.categoryName || undefined}
            width={previewStyle === "picture" ? "max-w-5xl" : "max-w-3xl"}
            footer={
                <>
                    <Button variant="ghost" size="sm" onClick={onClose}>
                        {t("common.close")}
                    </Button>
                    {onSync ? (
                        <Button
                            variant="outline"
                            size="sm"
                            icon={CloudUpload}
                            onClick={onSync}
                        >
                            {t("articleSync.title")}
                        </Button>
                    ) : null}
                    {onEdit ? (
                        <Button
                            variant="ink"
                            size="sm"
                            icon={FilePenLine}
                            onClick={onEdit}
                        >
                            {t("profile.blogManage.actions.edit")}
                        </Button>
                    ) : null}
                </>
            }
        >
            <div className="min-h-[240px]">
                {loading ? (
                    <PageSkeleton variant="detail" compact />
                ) : error ? (
                    <div className="py-12 text-center text-body text-danger-fg">
                        {t("profile.blogManage.loadError")}
                    </div>
                ) : post ? (
                    <div className="space-y-4">
                        <div className="flex items-center justify-end border-b border-border-subtle pb-3">
                            <PreviewStyleSwitch
                                value={previewStyle}
                                onChange={setPreviewStyle}
                                layoutId="blog-preview-modal-style"
                            />
                        </div>
                        {previewStyle === "picture" ? (
                            <PictureStylePreview
                                key={post.id}
                                title={post.title}
                                content={post.content || ""}
                                images={post.images}
                                coverImage={post.coverImage}
                                caption={post.caption}
                                onSetCover={handleSetCover}
                                settingCover={settingCover}
                            />
                        ) : previewStyle === "wechat" ? (
                            <WechatMpPreview
                                title={post.title}
                                coverImage={post.coverImage}
                                author={post.authorName || post.author}
                                content={post.content || ""}
                            />
                        ) : (
                            <article className="prose max-w-none">
                                <BlogMarkdown content={post.content || ""} />
                            </article>
                        )}
                    </div>
                ) : null}
            </div>
        </Drawer>
    );
};

export default BlogPreviewModal;
