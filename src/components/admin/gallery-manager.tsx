"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import type { LegacyColumnDef } from "@tanstack/react-table/legacy";
import { Controller, useForm } from "react-hook-form";
import { Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";

import {
  createGalleryItemAction,
  deleteGalleryItemAction,
  updateGalleryItemAction,
} from "@/actions/gallery";
import { DataTable } from "@/components/admin/data-table";
import { ImageDropzone } from "@/components/admin/image-dropzone";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { formatDate } from "@/lib/format";
import type { GalleryItem } from "@/lib/queries";
import {
  galleryCreateSchema,
  type GalleryFormValues,
  type GalleryKind,
} from "@/lib/validations/gallery";

const KIND_COPY: Record<
  GalleryKind,
  {
    heading: string;
    subtitle: string;
    addButton: string;
    editTitle: string;
    createTitle: string;
    titleHint: string;
    typeLabel: string;
    typeHint: string;
    folder: "portfolio" | "patterns";
    singular: string;
  }
> = {
  portfolio: {
    heading: "Portofolio Proyek",
    subtitle: "Kelola dokumentasi proyek yang pernah dikerjakan Sinar Berkah.",
    addButton: "Tambah Portofolio",
    editTitle: "Ubah Portofolio",
    createTitle: "Tambah Portofolio Baru",
    titleHint: "Contoh: Pagar balkon motif daun.",
    typeLabel: "Jenis Proyek",
    typeHint: "Contoh: Pagar, Railing, Kanopi, Sketsel.",
    folder: "portfolio",
    singular: "portofolio",
  },
  pattern: {
    heading: "Galeri Pola",
    subtitle: "Kelola koleksi motif cutting yang tampil pada halaman galeri pola.",
    addButton: "Tambah Pola",
    editTitle: "Ubah Pola",
    createTitle: "Tambah Pola Baru",
    titleHint: "Contoh: Pola LC 071 - LC 075.",
    typeLabel: "Kode atau Jenis Pola",
    typeHint: "Contoh: LC 071, Geometris, Floral.",
    folder: "patterns",
    singular: "pola",
  },
};

export function GalleryManager({
  kind,
  items,
}: {
  kind: GalleryKind;
  items: GalleryItem[];
}) {
  const copy = KIND_COPY[kind];
  const router = useRouter();
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<GalleryItem | null>(null);
  const [deleting, setDeleting] = useState<GalleryItem | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const validationSchema = useMemo(
    () =>
      editing?.imageUrl
        ? galleryCreateSchema.extend({
            imageUrl: z.union([
              z.literal(editing.imageUrl),
              galleryCreateSchema.shape.imageUrl,
            ]),
          })
        : galleryCreateSchema,
    [editing]
  );

  const form = useForm<GalleryFormValues>({
    resolver: zodResolver(validationSchema),
    mode: "onTouched",
    defaultValues: {
      title: "",
      type: "",
      description: "",
      imageUrl: "",
    },
  });

  function openCreate() {
    setEditing(null);
    form.reset({ title: "", type: "", description: "", imageUrl: "" });
    setSheetOpen(true);
  }

  function openEdit(item: GalleryItem) {
    setEditing(item);
    form.reset({
      title: item.title,
      type: item.type,
      description: item.description,
      imageUrl: item.imageUrl,
    });
    setSheetOpen(true);
  }

  async function onSubmit(values: GalleryFormValues) {
    if (uploadingImage) return;
    try {
      const payload: Partial<GalleryFormValues> = { ...values };
      if (editing && values.imageUrl === editing.imageUrl) {
        delete payload.imageUrl;
      }
      const result = editing
        ? await updateGalleryItemAction(kind, editing.id, payload)
        : await createGalleryItemAction(kind, values);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(
        editing
          ? `Data ${copy.singular} berhasil diperbarui.`
          : `Data ${copy.singular} baru berhasil ditambahkan.`
      );
      setSheetOpen(false);
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server. Coba lagi.");
    }
  }

  async function confirmDelete() {
    if (!deleting || busyDelete) return;
    setBusyDelete(true);
    try {
      const result = await deleteGalleryItemAction(kind, deleting.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Data ${copy.singular} dan foto terkait berhasil dihapus.`);
      setDeleting(null);
      router.refresh();
    } catch {
      toast.error(`Gagal menghapus data ${copy.singular}. Coba lagi.`);
    } finally {
      setBusyDelete(false);
    }
  }

  const columns: LegacyColumnDef<GalleryItem, unknown>[] = [
    {
      accessorKey: "title",
      header: "Judul",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="relative size-11 shrink-0 overflow-hidden rounded-md border bg-muted">
              {item.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.thumbUrl}
                  alt={item.title}
                  width={44}
                  height={44}
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <p className="max-w-[260px] truncate font-semibold">{item.title}</p>
              {item.description ? (
                <p className="max-w-[260px] truncate text-xs text-muted-foreground">
                  {item.description}
                </p>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "type",
      header: copy.typeLabel,
      cell: ({ row }) => <Badge variant="outline">{row.original.type}</Badge>,
    },
    {
      accessorKey: "updatedAt",
      header: "Diperbarui",
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {formatDate(row.original.updatedAt)}
        </span>
      ),
    },
    {
      id: "actions",
      header: () => <span className="sr-only">Aksi</span>,
      enableSorting: false,
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex justify-end gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Ubah ${item.title}`}
              onClick={() => openEdit(item)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              aria-label={`Hapus ${item.title}`}
              onClick={() => setDeleting(item)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">
            {copy.heading}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{copy.subtitle}</p>
        </div>
        <Button
          type="button"
          onClick={openCreate}
          className="bg-brand text-white hover:bg-brand-hover"
        >
          <Plus className="mr-2 size-4" aria-hidden="true" />
          {copy.addButton}
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={items}
        caption={copy.heading}
        searchPlaceholder={`Cari judul atau ${copy.typeLabel.toLowerCase()}...`}
        emptyMessage={`Belum ada data ${copy.singular}.`}
      />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{editing ? copy.editTitle : copy.createTitle}</SheetTitle>
            <SheetDescription>
              Data akan langsung diperbarui pada situs publik Sinar Berkah.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-5 px-4 pb-6"
          >
            <div className="space-y-1.5">
              <Label htmlFor="gallery-title">
                Judul <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <Input
                id="gallery-title"
                {...form.register("title")}
                placeholder={copy.titleHint}
                aria-invalid={Boolean(form.formState.errors.title)}
                aria-describedby={form.formState.errors.title ? "gallery-title-error" : undefined}
              />
              {form.formState.errors.title ? (
                <p id="gallery-title-error" className="text-xs font-medium text-destructive">
                  {form.formState.errors.title.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gallery-type">
                {copy.typeLabel}{" "}
                <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <Input
                id="gallery-type"
                {...form.register("type")}
                placeholder={copy.typeHint}
                aria-invalid={Boolean(form.formState.errors.type)}
                aria-describedby={form.formState.errors.type ? "gallery-type-error" : undefined}
              />
              {form.formState.errors.type ? (
                <p id="gallery-type-error" className="text-xs font-medium text-destructive">
                  {form.formState.errors.type.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gallery-description">Deskripsi</Label>
              <Textarea
                id="gallery-description"
                rows={4}
                {...form.register("description")}
                placeholder="Detail singkat mengenai hasil pengerjaan atau motif..."
                aria-invalid={Boolean(form.formState.errors.description)}
                aria-describedby={
                  form.formState.errors.description ? "gallery-description-error" : undefined
                }
              />
              {form.formState.errors.description ? (
                <p id="gallery-description-error" className="text-xs font-medium text-destructive">
                  {form.formState.errors.description.message}
                </p>
              ) : null}
            </div>

            <Controller
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <ImageDropzone
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBusyChange={setUploadingImage}
                  folder={copy.folder}
                  required
                  error={form.formState.errors.imageUrl?.message}
                />
              )}
            />

            <SheetFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setSheetOpen(false)}
              >
                Batal
              </Button>
              <Button
                type="submit"
                disabled={form.formState.isSubmitting || uploadingImage}
                className="bg-brand text-white hover:bg-brand-hover"
              >
                {form.formState.isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
                    Menyimpan...
                  </>
                ) : editing ? (
                  "Simpan Perubahan"
                ) : (
                  copy.addButton
                )}
              </Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>

      <AlertDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && !busyDelete) setDeleting(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Hapus {copy.singular} ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Data <strong>{deleting?.title}</strong> beserta file fotonya di Cloudflare R2 akan
              dihapus secara permanen. Tindakan ini tidak dapat dibatalkan.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busyDelete}>Batal</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={(event) => {
                event.preventDefault();
                void confirmDelete();
              }}
              disabled={busyDelete}
            >
              {busyDelete ? "Menghapus..." : "Ya, Hapus"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
