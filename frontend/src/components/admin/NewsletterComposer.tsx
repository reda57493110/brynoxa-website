import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/api/adminApi";
import { getErrorMessage } from "@/api/client";
import { Panel } from "@/components/admin/Panel";
import { ProductSearch } from "@/components/admin/PageHeaderProducts";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { SafeImage } from "@/components/ui/SafeImage";
import { SiteIcon } from "@/components/ui/SiteIcon";
import { Spinner } from "@/components/ui/Spinner";
import { Textarea } from "@/components/ui/Textarea";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { sizedImageUrl } from "@/lib/image";
import { toast } from "@/store/toastStore";
import type {
  NewsletterCampaign,
  NewsletterDraft,
  NewsletterSendResult,
  Product,
} from "@/types";

const photo = (p: Product) =>
  p.images?.find((i) => i.isPrimary)?.url || p.images?.[0]?.url;

function sentToast(r: NewsletterSendResult) {
  if (r.left)
    toast.success(
      `Sent to ${r.sentNow}. ${r.left} still waiting: click “Continue sending” (tomorrow if today’s email limit is reached).`,
    );
  else
    toast.success(
      `Newsletter sent to ${r.sent} subscriber${r.sent === 1 ? "" : "s"}`,
    );
}

/**
 * Admin → Inbox → Newsletter: write a short email (subject, message, up to 6 products), preview
 * it, send a test to yourself, then send it to every subscriber. Each email carries a personal
 * unsubscribe link. Sent in groups of 100 (the email service's free daily limit): a longer list
 * is finished with "Continue sending". Server: services/newsletter.service.ts.
 */
export function NewsletterComposer() {
  const qc = useQueryClient();
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [products, setProducts] = useState<Product[]>([]);
  const [picking, setPicking] = useState(false);
  const [previewHtml, setPreviewHtml] = useState("");
  const [confirm, setConfirm] = useState(false);

  const overview = useQuery({
    queryKey: ["admin-newsletter"],
    queryFn: async () => (await adminApi.newsletter.overview()).data.data,
  });
  const o = overview.data;
  const max = o?.maxProducts ?? 6;
  const draft: NewsletterDraft = {
    subject: subject.trim(),
    message: message.trim(),
    productIds: products.map((p) => p._id),
  };
  const filled = draft.subject.length > 0 && draft.message.length > 0;
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-newsletter"] });
    qc.invalidateQueries({ queryKey: ["admin-subscribers"] });
  };

  const addProduct = useMutation({
    mutationFn: async (id: string) =>
      (await adminApi.products.get(id)).data.data,
    onSuccess: (p) => {
      setProducts((cur) =>
        cur.some((x) => x._id === p._id) || cur.length >= max
          ? cur
          : [...cur, p],
      );
      setPicking(false);
    },
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const preview = useMutation({
    mutationFn: async () =>
      (await adminApi.newsletter.preview(draft)).data.data,
    onSuccess: (r) => setPreviewHtml(r.html),
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const test = useMutation({
    mutationFn: async () => (await adminApi.newsletter.test(draft)).data.data,
    onSuccess: (r) => toast.success(`Test sent to ${r.sentTo}`),
    onError: (e) => toast.error(getErrorMessage(e)),
  });
  const send = useMutation({
    mutationFn: async () => (await adminApi.newsletter.send(draft)).data.data,
    onSuccess: (r) => {
      sentToast(r);
      setConfirm(false);
      setSubject("");
      setMessage("");
      setProducts([]);
      refresh();
    },
    onError: (e) => {
      toast.error(getErrorMessage(e));
      setConfirm(false);
      refresh();
    },
  });
  const resume = useMutation({
    mutationFn: async (id: string) =>
      (await adminApi.newsletter.continue(id)).data.data,
    onSuccess: (r) => {
      sentToast(r);
      refresh();
    },
    onError: (e) => {
      toast.error(getErrorMessage(e));
      refresh();
    },
  });

  if (overview.isLoading) {
    return (
      <div className="flex justify-center py-8">
        <Spinner />
      </div>
    );
  }

  const subscribers = o?.subscribers ?? 0;
  return (
    <div className="space-y-4">
      <Panel
        title="Write a newsletter"
        description={`Sent to the ${subscribers} subscriber${subscribers === 1 ? "" : "s"} who signed up on the Contact page. Every email has an Unsubscribe link.`}
      >
        <div className="space-y-4">
          {o && !o.emailReady ? (
            <p className="rounded-xl border border-[var(--warning,#b7791f)] p-3 text-sm">
              Email is not set up on the server yet (Resend key and sender
              address in Vercel), so nothing can be sent.
            </p>
          ) : null}
          <Input
            label="Subject"
            placeholder="New RTX laptops just arrived"
            value={subject}
            maxLength={150}
            onChange={(e) => setSubject(e.target.value)}
          />
          <Textarea
            label="Message"
            placeholder={"Hello,\n\nThis week we received…"}
            value={message}
            maxLength={5000}
            rows={6}
            onChange={(e) => setMessage(e.target.value)}
          />

          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <p className="text-sm font-medium">
                Products{" "}
                <span className="font-normal text-[var(--fg-muted)]">
                  (optional, up to {max}: shown as cards with photo and price)
                </span>
              </p>
              {products.length < max ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPicking(true)}
                >
                  <SiteIcon name="plus" size={14} /> Add a product
                </Button>
              ) : null}
            </div>
            {products.length ? (
              <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {products.map((p) => (
                  <li
                    key={p._id}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-[var(--border)] p-2"
                  >
                    <span className="block size-11 shrink-0 overflow-hidden rounded-lg bg-white">
                      {photo(p) ? (
                        <SafeImage
                          src={sizedImageUrl(photo(p)!, 120)}
                          alt=""
                          className="h-full w-full object-contain"
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {p.name}
                      </span>
                      <span className="block text-xs text-[var(--fg-muted)]">
                        {formatCurrency(p.price)}
                      </span>
                    </span>
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      onClick={() =>
                        setProducts((cur) => cur.filter((x) => x._id !== p._id))
                      }
                      className="grid size-8 shrink-0 place-items-center rounded-lg text-[var(--fg-muted)] hover:text-[var(--danger)]"
                    >
                      <SiteIcon name="close" size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-4">
            <Button
              variant="outline"
              disabled={!filled}
              loading={preview.isPending}
              onClick={() => preview.mutate()}
            >
              <SiteIcon name="view-one" size={15} /> Preview
            </Button>
            <Button
              variant="outline"
              disabled={!filled || !o?.emailReady}
              loading={test.isPending}
              onClick={() => test.mutate()}
            >
              <SiteIcon name="mail" size={15} /> Send me a test
            </Button>
            <Button
              disabled={!filled || !subscribers || !o?.emailReady}
              onClick={() => setConfirm(true)}
            >
              <SiteIcon name="send" size={15} /> Send to {subscribers}{" "}
              subscriber{subscribers === 1 ? "" : "s"}
            </Button>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Tip: send yourself a test first and open it on your phone. Sent{" "}
            {o?.batch ?? 100} at a time — the free email plan allows about 100
            emails a day (order emails included), so a longer list continues the
            next day with “Continue sending”. Nobody gets it twice.
          </p>
        </div>
      </Panel>

      {o?.campaigns.length ? (
        <Panel
          title="Newsletters sent"
          description={
            o.unsubscribed
              ? `${o.unsubscribed} people unsubscribed so far.`
              : undefined
          }
        >
          <ul className="-my-2 divide-y divide-[var(--border)]">
            {o.campaigns.map((c: NewsletterCampaign) => (
              <li
                key={c._id}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">
                    {c.subject}
                  </span>
                  <span className="block text-xs text-[var(--fg-muted)]">
                    {formatDateTime(c.createdAt)}
                    {c.sentBy ? ` · ${c.sentBy}` : ""} · sent to {c.sent}
                    {c.left ? ` · ${c.left} waiting` : ""}
                  </span>
                </span>
                {c.left && !c.finishedAt ? (
                  <Button
                    size="sm"
                    loading={resume.isPending && resume.variables === c._id}
                    onClick={() => resume.mutate(c._id)}
                  >
                    Continue sending ({Math.min(c.left, o.batch)})
                  </Button>
                ) : (
                  <span className="text-xs font-medium text-[var(--success)]">
                    {c.left ? "Stopped (a newer one was sent)" : "Done"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}

      <Modal
        open={picking}
        onClose={() => setPicking(false)}
        title="Add a product to the newsletter"
        size="lg"
      >
        <ProductSearch
          currentId=""
          chosenIds={products.map((p) => p._id)}
          actionLabel="Add"
          saving={addProduct.isPending}
          onSelect={(id) => addProduct.mutate(id)}
        />
      </Modal>

      <Modal
        open={Boolean(previewHtml)}
        onClose={() => setPreviewHtml("")}
        title="Preview"
        size="lg"
      >
        <iframe
          title="Newsletter preview"
          srcDoc={previewHtml}
          sandbox=""
          className="h-[70vh] w-full rounded-xl border border-[var(--border)] bg-white"
        />
      </Modal>

      <ConfirmDialog
        open={confirm}
        title={`Send to ${subscribers} subscriber${subscribers === 1 ? "" : "s"}?`}
        description={`“${draft.subject}” will be emailed now${subscribers > (o?.batch ?? 100) ? ` to the first ${o?.batch ?? 100}; the rest with “Continue sending”` : ""}. This cannot be undone.`}
        confirmLabel="Send now"
        loading={send.isPending}
        onClose={() => setConfirm(false)}
        onConfirm={() => send.mutate()}
      />
    </div>
  );
}
