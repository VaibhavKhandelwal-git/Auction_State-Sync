import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { ArrowLeft, ArrowRight, Check, ImagePlus, Trash2, UploadCloud } from "lucide-react";
import toast from "react-hot-toast";
import PageShell from "../components/layout/PageShell";
import Button from "../components/ui/Button";
import { createAuction, uploadAuctionImage } from "../api/auctions";
import type { AuctionCategory, AuctionImage, WorkspaceStateData } from "../types/api";
import { categoryLabels, extractError, formatPrice } from "../lib/utils";
import { fromPersistedAuctionStep, toPersistedAuctionStep } from "../lib/auctionDraftStep.js";
import { useWorkspaceStore } from "../store/useWorkspaceStore";

interface AuctionDraft {
  title: string;
  description: string;
  category: AuctionCategory | "";
  images: AuctionImage[];
  startingPrice: string;
  startTime: string;
  endTime: string;
  step: number;
}

const initialDraft: AuctionDraft = {
  title: "",
  description: "",
  category: "",
  images: [],
  startingPrice: "",
  startTime: "",
  endTime: "",
  step: 0,
};

const CreateAuctionPage = () => {
  const navigate = useNavigate();
  const { state: workspaceState, applyOp, isOnline, deviceId } = useWorkspaceStore();
  const [form, setForm] = useState<AuctionDraft>(initialDraft);
  const [isUploading, setIsUploading] = useState(false);
  const [isPublishing, setIsPublishing] = useState(false);
  const [uploadPreviews, setUploadPreviews] = useState<Array<{ id: string; url: string }>>([]);
  const [error, setError] = useState("");
  const changedByUser = useRef(false);
  const previewUrls = useRef(new Set<string>());

  useEffect(() => {
    const saved = workspaceState.auctionForm;
    if (!saved || changedByUser.current) return;
    setForm({
      ...initialDraft,
      title: saved.title ?? "",
      description: saved.description ?? "",
      category: (saved.category ?? "") as AuctionCategory | "",
      images: saved.images ?? [],
      startingPrice: saved.startingPrice === undefined ? "" : String(saved.startingPrice),
      startTime: saved.startTime ?? "",
      endTime: saved.endTime ?? "",
      step: saved.step === undefined ? 0 : fromPersistedAuctionStep(saved.step),
    });
  }, [workspaceState.auctionForm]);

  useEffect(() => () => {
    previewUrls.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  useEffect(() => {
    if (!changedByUser.current || !deviceId) return;
    const timeout = window.setTimeout(() => {
      const auctionForm: NonNullable<WorkspaceStateData["auctionForm"]> = {
        title: form.title,
        description: form.description,
        category: form.category,
        images: form.images,
        startingPrice: form.startingPrice ? Number(form.startingPrice) : undefined,
        startTime: form.startTime,
        endTime: form.endTime,
        step: toPersistedAuctionStep(form.step),
      };
      void applyOp("UPDATE_AUCTION_FORM", { auctionForm }).catch((cause: unknown) => toast.error(extractError(cause)));
    }, 500);
    return () => window.clearTimeout(timeout);
  }, [applyOp, deviceId, form]);

  const changeForm = <K extends keyof AuctionDraft>(key: K, value: AuctionDraft[K]) => {
    changedByUser.current = true;
    setForm((current) => ({ ...current, [key]: value }));
    setError("");
  };

  const addImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    const available = 4 - form.images.length - uploadPreviews.length;
    if (files.length > available) {
      toast.error(`You can add ${Math.max(available, 0)} more image${available === 1 ? "" : "s"} (4 maximum).`);
    }
    const selected = files.slice(0, Math.max(available, 0));
    if (selected.some((file) => !file.type.startsWith("image/"))) {
      toast.error("Choose image files only.");
      return;
    }
    if (!selected.length) return;
    if (!isOnline) {
      toast.error("Image upload needs an internet connection.");
      return;
    }

    changedByUser.current = true;
    const queued = selected.map((file) => {
      const id = crypto.randomUUID();
      const url = URL.createObjectURL(file);
      previewUrls.current.add(url);
      return { file, id, url };
    });
    setUploadPreviews((current) => [...current, ...queued.map(({ id, url }) => ({ id, url }))]);
    setIsUploading(true);
    for (const item of queued) {
      try {
        const uploaded = await uploadAuctionImage(item.file);
        setForm((current) => ({ ...current, images: [...current.images, uploaded] }));
      } catch (cause: unknown) {
        toast.error(extractError(cause));
      } finally {
        URL.revokeObjectURL(item.url);
        previewUrls.current.delete(item.url);
        setUploadPreviews((current) => current.filter((preview) => preview.id !== item.id));
      }
    }
    setIsUploading(false);
  };

  const removeImage = (image: AuctionImage) => {
    changedByUser.current = true;
    setForm((current) => ({ ...current, images: current.images.filter((item) => item.publicId !== image.publicId) }));
  };

  const validateStep = (step: number): string => {
    if (step === 0) {
      if (!form.title.trim() || !form.description.trim() || !form.category) return "Add a title, description, and category to continue.";
    }
    if (step === 1 && (form.images.length !== 4 || isUploading)) return "Upload four item images before continuing.";
    if (step === 2) {
      const price = Number(form.startingPrice);
      if (!Number.isFinite(price) || price < 250 || price > 1_000_000) return "Starting price must be between ₹250 and ₹10 lakh.";
    }
    if (step === 3) {
      const start = new Date(form.startTime).getTime();
      const end = new Date(form.endTime).getTime();
      const duration = end - start;
      if (!Number.isFinite(start) || start < Date.now() + 15 * 60 * 1000) return "Choose a start time at least 15 minutes from now.";
      if (!Number.isFinite(end) || duration < 10_000 || duration > 23 * 60 * 60 * 1000) return "The auction must last between 10 seconds and 23 hours.";
    }
    return "";
  };

  const nextStep = () => {
    const message = validateStep(form.step);
    if (message) {
      setError(message);
      return;
    }
    changedByUser.current = true;
    setForm((current) => ({ ...current, step: Math.min(current.step + 1, 4) }));
  };

  const publish = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const message = validateStep(3);
    if (message) {
      setError(message);
      setForm((current) => ({ ...current, step: 3 }));
      return;
    }
    if (!isOnline) {
      setError("Publishing needs an internet connection. Your draft is saved on this device.");
      return;
    }
    if (!form.category) return;

    setIsPublishing(true);
    setError("");
    try {
      const auction = await createAuction({
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category,
        images: form.images,
        startingPrice: Number(form.startingPrice),
        startTime: new Date(form.startTime).toISOString(),
        endTime: new Date(form.endTime).toISOString(),
      });
      toast.success("Your auction is live.");
      navigate(`/auctions/${auction.id}`);
      void applyOp("CLEAR_AUCTION_FORM", { auctionForm: null }).catch((cause: unknown) => {
        toast.error(`Auction published, but the saved draft could not be cleared: ${extractError(cause)}`);
      });
    } catch (cause: unknown) {
      const message = extractError(cause);
      setError(message);
      toast.error(message);
    } finally {
      setIsPublishing(false);
    }
  };

  const steps = ["Details", "Images", "Price", "Timing", "Review"];
  const step = form.step;

  return (
    <PageShell>
      <div className="mx-auto max-w-3xl">
        <button type="button" onClick={() => navigate(-1)} className="mb-5 inline-flex items-center gap-2 text-sm text-muted transition-colors hover:text-accent"><ArrowLeft className="size-4" /> Go back</button>
        <header className="mb-7">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">Seller studio</p>
          <h1 className="mt-2 font-display text-4xl font-semibold">Create an auction</h1>
          <p className="mt-2 text-sm text-muted">A few thoughtful details help the right buyer find it.</p>
        </header>

        <div className="mb-6 grid grid-cols-5 gap-2" aria-label="Auction creation progress">
          {steps.map((label, index) => (
            <div key={label} className="min-w-0">
              <div className={`mb-2 h-1 rounded-full ${index <= step ? "bg-accent" : "bg-surface-2"}`} />
              <span className={`text-[10px] sm:text-xs ${index === step ? "font-semibold text-ink" : "text-muted"}`}>{label}</span>
            </div>
          ))}
        </div>

        <form onSubmit={publish} className="rounded-xl border border-line bg-surface p-5 sm:p-8">
          {step === 0 && (
            <div className="animate-fade-up space-y-5">
              <StepHeading title="Tell us what you’re listing" description="Keep it clear and describe what makes it special." />
              <Field label="Auction title">
                <input required maxLength={100} value={form.title} onChange={(event) => changeForm("title", event.target.value)} placeholder="A name buyers will remember" className={inputClass} />
              </Field>
              <Field label="Description">
                <textarea required rows={5} maxLength={2000} value={form.description} onChange={(event) => changeForm("description", event.target.value)} placeholder="Condition, details, history — anything a buyer should know" className={`${inputClass} resize-y`} />
              </Field>
              <Field label="Category">
                <select required value={form.category} onChange={(event) => changeForm("category", event.target.value as AuctionCategory | "")} className={inputClass}>
                  <option value="">Choose a category</option>
                  {Object.entries(categoryLabels).map(([category, label]) => <option value={category} key={category}>{label}</option>)}
                </select>
              </Field>
            </div>
          )}

          {step === 1 && (
            <div className="animate-fade-up space-y-5">
              <StepHeading title="Show it from every angle" description="Four clear photos help buyers make a confident decision." />
              <label className={`flex min-h-44 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-line bg-bg p-6 text-center transition hover:border-accent ${form.images.length >= 4 || isUploading || !isOnline ? "pointer-events-none opacity-60" : ""}`}>
                <UploadCloud className="size-7 text-accent" />
                <span className="mt-3 text-sm font-medium">{isUploading ? "Uploading images…" : "Select photos to upload"}</span>
                <span className="mt-1 text-xs text-muted">Exactly four images · PNG, JPG, WEBP</span>
                <input type="file" accept="image/*" multiple disabled={form.images.length >= 4 || isUploading || !isOnline} onChange={addImages} className="sr-only" />
              </label>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {form.images.map((image, index) => (
                  <div key={image.publicId} className="group relative aspect-square overflow-hidden rounded-lg border border-line bg-surface-2">
                    <img src={image.url} alt={`Auction item ${index + 1}`} className="size-full object-cover" />
                    <button type="button" onClick={() => removeImage(image)} aria-label={`Remove image ${index + 1}`} className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-bg/90 text-ink opacity-0 transition group-hover:opacity-100 focus:opacity-100"><Trash2 className="size-4" /></button>
                  </div>
                ))}
                {uploadPreviews.map((preview) => (
                  <div key={preview.id} className="relative aspect-square overflow-hidden rounded-lg border border-line bg-surface-2">
                    <img src={preview.url} alt="Image upload preview" className="size-full object-cover opacity-70" />
                    <span className="absolute inset-0 flex items-center justify-center"><UploadCloud className="size-5 animate-pulse text-white drop-shadow" /></span>
                  </div>
                ))}
                {Array.from({ length: Math.max(0, 4 - form.images.length - uploadPreviews.length) }, (_, index) => (
                  <div key={`empty-${index}`} className="flex aspect-square items-center justify-center rounded-lg border border-dashed border-line bg-bg text-muted"><ImagePlus className="size-5" /></div>
                ))}
              </div>
              <p className="text-xs text-muted">{form.images.length + uploadPreviews.length} of 4 images added. Uploads are stored with the existing listing image service.</p>
            </div>
          )}

          {step === 2 && (
            <div className="animate-fade-up space-y-5">
              <StepHeading title="Set your starting price" description="Bids must meet the starting price and are charged to the bidder’s wallet." />
              <Field label="Starting price">
                <div className="flex items-center rounded-lg border border-line bg-bg px-3 focus-within:border-accent">
                  <span className="text-sm text-muted">₹</span>
                  <input required type="number" min="250" max="1000000" step="1" value={form.startingPrice} onChange={(event) => changeForm("startingPrice", event.target.value)} placeholder="250" className="w-full bg-transparent px-2 py-3 text-sm outline-none" />
                </div>
              </Field>
              <p className="rounded-lg bg-surface-2 p-4 text-sm leading-6 text-muted">Starting prices can be from ₹250 to ₹10 lakh. The auction API applies the final validation when you publish.</p>
            </div>
          )}

          {step === 3 && (
            <div className="animate-fade-up space-y-5">
              <StepHeading title="Choose when it runs" description="Set a start at least 15 minutes from now. Auctions can run for up to 23 hours." />
              <Field label="Start time">
                <input required type="datetime-local" value={form.startTime} onChange={(event) => changeForm("startTime", event.target.value)} className={inputClass} />
              </Field>
              <Field label="End time">
                <input required type="datetime-local" value={form.endTime} onChange={(event) => changeForm("endTime", event.target.value)} className={inputClass} />
              </Field>
              <p className="text-xs text-muted">Times are interpreted in your local timezone and sent to the server as ISO timestamps.</p>
            </div>
          )}

          {step === 4 && (
            <div className="animate-fade-up space-y-5">
              <StepHeading title="Review your auction" description="Make sure everything is right before publishing." />
              <div className="flex gap-3 overflow-x-auto pb-1">
                {form.images.map((image, index) => <img key={image.publicId} src={image.url} alt={`Review item image ${index + 1}`} className="size-20 flex-none rounded-md border border-line object-cover sm:size-24" />)}
              </div>
              <div className="rounded-lg border border-line bg-bg p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{form.category ? categoryLabels[form.category] : ""}</p>
                <h2 className="mt-2 font-display text-2xl font-semibold">{form.title}</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-muted">{form.description}</p>
                <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-3">
                  <ReviewItem label="Starting price" value={formatPrice(Number(form.startingPrice))} />
                  <ReviewItem label="Starts" value={form.startTime ? new Date(form.startTime).toLocaleString() : "—"} />
                  <ReviewItem label="Ends" value={form.endTime ? new Date(form.endTime).toLocaleString() : "—"} />
                </div>
              </div>
              {!isOnline && <p className="text-sm text-negative">You’re offline. Your draft is saved, but publishing will be available when you reconnect.</p>}
            </div>
          )}

          {error && <p role="alert" className="mt-5 animate-fade-up rounded-lg border border-negative/30 bg-negative/10 px-4 py-3 text-sm text-negative">{error}</p>}

          <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
            <Button type="button" variant="ghost" disabled={step === 0 || isPublishing} onClick={() => changeForm("step", Math.max(0, step - 1))}>
              <ArrowLeft className="size-4" /> Back
            </Button>
            {step < 4 ? (
              <Button type="button" onClick={nextStep} disabled={isUploading}><span>Continue</span><ArrowRight className="size-4" /></Button>
            ) : (
              <Button type="submit" loading={isPublishing} disabled={!isOnline || isUploading}><Check className="size-4" /> Publish auction</Button>
            )}
          </div>
          {!isOnline && <p className="mt-3 text-right text-xs text-muted">Draft changes sync when you’re back online.</p>}
        </form>
      </div>
    </PageShell>
  );
};

const inputClass = "w-full rounded-lg border border-line bg-bg px-3 py-3 text-sm text-ink outline-none transition focus:border-accent";

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="block space-y-2">
    <span className="text-sm font-medium">{label}</span>
    {children}
  </label>
);

const StepHeading = ({ title, description }: { title: string; description: string }) => (
  <div className="mb-6">
    <h2 className="font-display text-2xl font-semibold">{title}</h2>
    <p className="mt-1 text-sm text-muted">{description}</p>
  </div>
);

const ReviewItem = ({ label, value }: { label: string; value: string }) => (
  <div><p className="text-xs text-muted">{label}</p><p className="mt-1 text-sm font-medium">{value}</p></div>
);

export default CreateAuctionPage;
