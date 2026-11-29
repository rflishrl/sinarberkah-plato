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
  createProductAction,
  deleteProductAction,
  updateProductAction,
} from "@/actions/products";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { formatDate, formatRupiah } from "@/lib/format";
import type { ProductItem } from "@/lib/queries";
import {
  productCreateSchema,
  type ProductFormValues,
} from "@/lib/validations/product";

export function ProductManager({ items }: { items: ProductItem[] }) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all");
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<ProductItem | null>(null);
  const [deleting, setDeleting] = useState<ProductItem | null>(null);
  const [busyDelete, setBusyDelete] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);

  const validationSchema = useMemo(
    () =>
      editing?.imageUrl
        ? productCreateSchema.extend({
            imageUrl: z
              .union([z.literal(editing.imageUrl), productCreateSchema.shape.imageUrl])
              .default(""),
          })
        : productCreateSchema,
    [editing]
  );

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(validationSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      category: "",
      description: "",
      price: 0,
      imageUrl: "",
      isActive: true,
    },
  });

  const filteredItems = useMemo(() => {
    if (statusFilter === "active") return items.filter((item) => item.isActive);
    if (statusFilter === "inactive") return items.filter((item) => !item.isActive);
    return items;
  }, [items, statusFilter]);

  function openCreate() {
    setEditing(null);
    form.reset({
      name: "",
      category: "",
      description: "",
      price: 0,
      imageUrl: "",
      isActive: true,
    });
    setSheetOpen(true);
  }

  function openEdit(item: ProductItem) {
    setEditing(item);
    form.reset({
      name: item.name,
      category: item.category,
      description: item.description,
      price: item.price,
      imageUrl: item.imageUrl,
      isActive: item.isActive,
    });
    setSheetOpen(true);
  }

  async function onSubmit(values: ProductFormValues) {
    if (uploadingImage) return;
    try {
      const payload: Partial<ProductFormValues> = { ...values };
      if (editing && values.imageUrl === editing.imageUrl) {
        delete payload.imageUrl;
      }
      const result = editing
        ? await updateProductAction(editing.id, payload)
        : await createProductAction(values);

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      toast.success(
        editing ? "Produk berhasil diperbarui." : "Produk baru berhasil ditambahkan."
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
      const result = await deleteProductAction(deleting.id);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Produk dan foto terkait berhasil dihapus.");
      setDeleting(null);
      router.refresh();
    } catch {
      toast.error("Gagal menghapus produk. Coba lagi.");
    } finally {
      setBusyDelete(false);
    }
  }

  const columns: LegacyColumnDef<ProductItem, unknown>[] = [
    {
      accessorKey: "name",
      header: "Produk",
      cell: ({ row }) => {
        const item = row.original;
        return (
          <div className="flex items-center gap-3">
            <div className="relative size-11 shrink-0 overflow-hidden rounded-md border bg-muted">
              {item.thumbUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.thumbUrl}
                  alt={item.name}
                  width={44}
                  height={44}
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : null}
            </div>
            <div className="min-w-0">
              <p className="max-w-[240px] truncate font-semibold">{item.name}</p>
              <p className="text-xs text-muted-foreground">
                {item.category || "Tanpa kategori"}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "price",
      header: "Harga",
      cell: ({ row }) => (
        <span className="font-semibold tabular-nums">
          {formatRupiah(row.original.price)}
        </span>
      ),
    },
    {
      accessorKey: "isActive",
      header: "Status",
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant={row.original.isActive ? "outline" : "secondary"}>
          {row.original.isActive ? "Aktif" : "Nonaktif"}
        </Badge>
      ),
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
              aria-label={`Ubah ${item.name}`}
              onClick={() => openEdit(item)}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="text-destructive hover:text-destructive"
              aria-label={`Hapus ${item.name}`}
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
            Katalog Produk
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Kelola daftar produk dan harga yang ditampilkan pada halaman katalog Sinar Berkah.
          </p>
        </div>
        <Button
          type="button"
          onClick={openCreate}
          className="bg-brand text-white hover:bg-brand-hover"
        >
          <Plus className="mr-2 size-4" aria-hidden="true" />
          Tambah Produk
        </Button>
      </div>

      <DataTable
        columns={columns}
        data={filteredItems}
        caption="Daftar katalog produk Sinar Berkah"
        searchPlaceholder="Cari nama atau kategori produk..."
        emptyMessage="Belum ada produk yang sesuai."
        toolbarExtra={
          <Select
            value={statusFilter}
            onValueChange={(value) =>
              setStatusFilter(value as "all" | "active" | "inactive")
            }
          >
            <SelectTrigger className="w-[150px]" aria-label="Filter status produk">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua status</SelectItem>
              <SelectItem value="active">Aktif saja</SelectItem>
              <SelectItem value="inactive">Nonaktif saja</SelectItem>
            </SelectContent>
          </Select>
        }
      />

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
          <SheetHeader>
            <SheetTitle>{editing ? "Ubah Produk" : "Tambah Produk Baru"}</SheetTitle>
            <SheetDescription>
              Perubahan akan langsung memperbarui katalog publik Sinar Berkah.
            </SheetDescription>
          </SheetHeader>

          <form
            onSubmit={form.handleSubmit(onSubmit)}
            noValidate
            className="mt-6 space-y-5 px-4 pb-6"
          >
            <div className="space-y-1.5">
              <Label htmlFor="product-name">
                Nama Produk <span aria-hidden="true" className="text-destructive">*</span>
              </Label>
              <Input
                id="product-name"
                {...form.register("name")}
                placeholder="Contoh: Pagar Ornamen Motif Daun"
                aria-invalid={Boolean(form.formState.errors.name)}
                aria-describedby={form.formState.errors.name ? "product-name-error" : undefined}
              />
              {form.formState.errors.name ? (
                <p id="product-name-error" className="text-xs font-medium text-destructive">
                  {form.formState.errors.name.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="product-category">Kategori</Label>
                <Input
                  id="product-category"
                  {...form.register("category")}
                  placeholder="Contoh: Pagar, Sketsel"
                  aria-invalid={Boolean(form.formState.errors.category)}
                  aria-describedby={
                    form.formState.errors.category ? "product-category-error" : undefined
                  }
                />
                {form.formState.errors.category ? (
                  <p id="product-category-error" className="text-xs font-medium text-destructive">
                    {form.formState.errors.category.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="product-price">
                  Harga (IDR) <span aria-hidden="true" className="text-destructive">*</span>
                </Label>
                <Input
                  id="product-price"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1000}
                  {...form.register("price", { valueAsNumber: true })}
                  aria-invalid={Boolean(form.formState.errors.price)}
                  aria-describedby={form.formState.errors.price ? "product-price-error" : undefined}
                />
                {form.formState.errors.price ? (
                  <p id="product-price-error" className="text-xs font-medium text-destructive">
                    {form.formState.errors.price.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="product-description">Deskripsi</Label>
              <Textarea
                id="product-description"
                rows={4}
                {...form.register("description")}
                placeholder="Spesifikasi bahan, ketebalan plat, ukuran, atau catatan finishing..."
                aria-invalid={Boolean(form.formState.errors.description)}
                aria-describedby={
                  form.formState.errors.description ? "product-description-error" : undefined
                }
              />
              {form.formState.errors.description ? (
                <p id="product-description-error" className="text-xs font-medium text-destructive">
                  {form.formState.errors.description.message}
                </p>
              ) : null}
            </div>

            <Controller
              control={form.control}
              name="isActive"
              render={({ field }) => (
                <div className="flex items-center justify-between rounded-lg border p-3.5">
                  <div>
                    <Label htmlFor="product-active" className="font-medium">
                      Tampilkan di Website
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Produk aktif muncul pada halaman katalog publik.
                    </p>
                  </div>
                  <Switch
                    id="product-active"
                    checked={Boolean(field.value)}
                    onCheckedChange={field.onChange}
                  />
                </div>
              )}
            />

            <Controller
              control={form.control}
              name="imageUrl"
              render={({ field }) => (
                <ImageDropzone
                  value={field.value ?? ""}
                  onChange={field.onChange}
                  onBusyChange={setUploadingImage}
                  folder="products"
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
                  "Tambah Produk"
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
            <AlertDialogTitle>Hapus produk ini?</AlertDialogTitle>
            <AlertDialogDescription>
              Produk <strong>{deleting?.name}</strong> beserta file fotonya di Cloudflare R2 akan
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
