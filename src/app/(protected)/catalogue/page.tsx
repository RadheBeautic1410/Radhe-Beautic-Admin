"use client";
import { Button } from "@/components/ui/button";
import syncCategoryData, {
  categoryAddition,
  clearStockData,
  generateCategoryPDF,
  getCategoryOverallStates,
  setStockReady,
  toggleVisibilityForCustomer,
} from "@/src/actions/category";
import { deleteCategory, fetchKurtiByCategory } from "@/src/actions/kurti";
import { Card, CardContent, CardHeader } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Skeleton } from "@/src/components/ui/skeleton";
import { PermissionGate } from "@/src/components/auth/permission-gate";
import { usePermissions } from "@/src/components/auth/permissions-provider";

/** The Actions / Stock Ready columns show when any admin action is allowed. */
const CATALOGUE_ADMIN_ACTIONS = [
  "catalogue.manageCategories",
  "catalogue.export",
  "catalogue.delete",
  "tasks.create",
] as const;

function KurtiCardSkeleton() {
  return (
    <div className="w-[300px] bg-white rounded-2xl shadow-md border border-gray-100 overflow-hidden flex flex-col justify-between h-[637px] text-left">
      <Skeleton className="h-72 w-full bg-gray-200 animate-pulse rounded-t-2xl" />
      <div className="p-4 space-y-4 flex-1 flex flex-col justify-between bg-white">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <Skeleton className="h-6 w-24 bg-gray-200 rounded animate-pulse" />
            <Skeleton className="h-4 w-12 bg-gray-200 rounded animate-pulse" />
          </div>
          <Skeleton className="h-7 w-20 bg-gray-200 rounded animate-pulse" />
          <div className="space-y-1.5 pt-2">
            <Skeleton className="h-3.5 w-16 bg-gray-150 rounded mb-1 animate-pulse" />
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-5 w-12 bg-gray-200 rounded animate-pulse" />
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 pt-3 border-t border-gray-100">
          <Skeleton className="h-9 flex-1 bg-gray-200 rounded animate-pulse" />
          <Skeleton className="h-9 w-9 bg-gray-200 rounded animate-pulse" />
          <Skeleton className="h-9 w-9 bg-gray-200 rounded animate-pulse" />
        </div>
      </div>
    </div>
  );
}
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
  PaginationLink,
  PaginationNext,
  PaginationPrevious,
} from "@/src/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { useCategories } from "@/src/hooks/useCategories";
import { useKurtiTypes } from "@/src/hooks/useKurtiTypes";
import { useKurtiSearch } from "@/src/hooks/useKurtieSearch";
import { categoryAddSchema } from "@/src/schemas";
import { UserRole } from "@prisma/client";
import { useCurrentRole } from "@/src/hooks/use-currrent-role";
import {
  Brush,
  BrushIcon,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit,
  FileDownIcon,
  LucideBrush,
  LucidePaintbrush,
  Layers,
  MoreVertical,
  Package,
  ShoppingBag,
  Trash2,
  TrendingUp,
  Filter,
  Eye,
  EyeOff,
  Share2,
  ClipboardList,
} from "lucide-react";
import CreateTaskDialog from "../_components/task/CreateTaskDialog";
import React, { useCallback, useEffect, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import * as z from "zod";
import EditCategoryModal from "../_components/category/EditCategoryModel";
import { DialogDemo } from "@/src/components/dialog-demo";
import { SheetDemo } from "@/src/components/sheet-demo";
import Link from "next/link";
import TypeEdit from "../_components/kurti/typeEdit";
import axios from "axios";
import JSZip from "jszip";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/src/components/ui/form";
import ImageUpload2 from "../_components/upload/imageUpload2";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SearchBar } from "@/src/components/Searchbar";
import KurtiPicCard from "../_components/kurti/kurtiPicCard";
import { HashLoader } from "react-spinners";
import { useDebounce } from "@/src/hooks/useDebounce";
import ClearStockModal from "../_components/category/ClearStockModel";
import { StockLocation } from "@/src/lib/godown";
import SetStockReadyModal from "../_components/category/StockReadyModel";
import { SizeSelectionModal } from "../_components/category/SizeSelectionModal";
import { FullSetModal } from "../_components/category/FullSetModal";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/src/components/ui/dropdown-menu";

interface Category {
  id: string;
  name: string;
  count: number;
  type: string;
  countTotal: number;
  totalItems: number;
  fullSetItems?: number;
  sellingPrice: number;
  actualPrice: number;
  customerPrice?: number;
  image?: string;
  bigPrice?: number;
  walletDiscount?: number;
  code?: string;
  kurtiType?: string;
  isStockReady: boolean;
  isVisibleForCustomer?: boolean;
  mrpPercentage?: number;
  description?: string | null;
  customerDescription?: string | null;
  weight?: number | null;
  bigSizeWeight?: number | null;
}

interface Kurti {
  id: string;
  category: string;
  code: string;
  images: any[];
  videos?: any[];
  sizes: any[];
  party: string;
  sellingPrice: string;
  actualPrice: string;
  isDeleted: boolean;
}

const SEARCH_TYPES = {
  DESIGN: "design",
  CATEGORY: "category",
  PRICE: "price",
  TYPE: "type",
} as const;

const SORT_TYPES = {
  PRICE_HIGH_TO_LOW: "PRICE_HIGH_TO_LOW",
  NAME: "NAME",
  PIECE_COUNT: "PIECE_COUNT",
  PRICE_LOW_TO_HIGH: "PRICE_LOW_TO_HIGH",
} as const;

const ITEMS_PER_PAGE = 150;
const KURTI_ITEMS_PER_PAGE = 12;

type SearchTypeValue = (typeof SEARCH_TYPES)[keyof typeof SEARCH_TYPES];

const ListPage = () => {
  // A shop login must not see the reseller (wholesale) price.
  const { can: canSee } = usePermissions();
  const hideResellerPrice = !canSee("catalogue.viewResellerPrice");
  const [isLoading, setIsLoading] = useState(true);
  const [searchValue, setSearchValue] = useState("");
  const [searchType, setSearchType] = useState<SearchTypeValue>(
    SEARCH_TYPES.DESIGN
  );
  const [sortType, setSortType] = useState<string>(
    SORT_TYPES.PRICE_HIGH_TO_LOW
  );
  const [kurtiTypeFilter, setKurtiTypeFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [downloadLoading, setDownloadLoading] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isImageSearchLoading, setIsImageSearchLoading] = useState(false);
  const [isSemanticSearch, setIsSemanticSearch] = useState(false);
  const [isTextSearchLoading, setIsTextSearchLoading] = useState(false);
  const [categoryStates, setCategoryStates] = useState({
    totalItems: 0,
    totalPices: 0,
    totalStockPrice: 0,
    totalFullSets: 0,
  });
  const kurtiTypeOptions = useKurtiTypes();
  const kurtiTypes = kurtiTypeOptions.map((t) => ({ key: t.key, value: t.name }));

  const usingDesignSearch = searchType === SEARCH_TYPES.DESIGN;

  const debounceSeaerchValue = useDebounce(searchValue, 400);

  useEffect(() => {
    (async () => {
      const res = await getCategoryOverallStates();
      setCategoryStates({
        totalItems: res.totalItems,
        totalPices: res.totalPices,
        totalStockPrice: res.totalStockPrice,
        totalFullSets: res.totalFullSets,
      });
    })();
  }, []);

  const {
    data: kurtiList,
    pagination: kurtiPagination,
    loading: kurtiLoading,
    error: kurtiError,
    setKurtiData,
  } = useKurtiSearch({
    page: currentPage,
    limit: KURTI_ITEMS_PER_PAGE,
    search: usingDesignSearch && !isSemanticSearch ? debounceSeaerchValue : "",
  });

  useEffect(() => {
    if (!isSemanticSearch) return;
    const query = debounceSeaerchValue.trim();
    if (!query || query.startsWith("🔍")) return;

    let cancelled = false;
    setIsTextSearchLoading(true);

    axios
      .post("/api/kurti/search-by-text", { text: query })
      .then((response) => {
        if (cancelled) return;
        if (response.data?.success && Array.isArray(response.data.data)) {
          setKurtiData(response.data.data);
        } else {
          toast.error("Failed to find matching designs");
        }
      })
      .catch((error: any) => {
        if (cancelled) return;
        const errMsg = error.response?.data?.error || error.message || "Failed to find matching designs";
        toast.error(errMsg);
      })
      .finally(() => {
        if (!cancelled) setIsTextSearchLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSemanticSearch, debounceSeaerchValue]);

  const handleToggleSemanticSearch = () => {
    setIsSemanticSearch((prev) => !prev);
    setSearchType(SEARCH_TYPES.DESIGN);
    setCurrentPage(1);
  };

  const {
    data: categoryList,
    pagination: categoryPagination,
    loading: catLoading,
    error: catError,
    setCategoryData,
  } = useCategories({
    page: currentPage,
    limit: ITEMS_PER_PAGE,
    search: !usingDesignSearch ? debounceSeaerchValue : "",
    searchType: searchType,
    sort: sortType,
    kurtiType: kurtiTypeFilter === "all" ? "" : kurtiTypeFilter,
  });

  const ImageModal = ({
    src,
    alt,
    onClose,
  }: {
    src: string;
    alt: string;
    onClose: () => void;
  }) => (
    <div
      className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50"
      onClick={onClose}
    >
      <div
        className="max-w-4xl max-h-[90vh] p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={src}
          alt={alt}
          className="max-w-screen-sm max-h-[85%] object-contain rounded-lg"
        />
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-white bg-black bg-opacity-50 rounded-full p-2 hover:bg-opacity-75"
        >
          ✕
        </button>
      </div>
    </div>
  );

  const form = useForm<z.infer<typeof categoryAddSchema>>({
    resolver: zodResolver(categoryAddSchema),
    defaultValues: {
      name: "",
      type: "",
      kurtiType: "",
      image: "",
      sellingPrice: undefined,
      actualPrice: undefined,
      customerPrice: undefined,
      bigPrice: undefined,
      customerBigPrice: undefined,
      price: undefined,
      mrpPercentage: 30,
      weight: undefined,
      bigSizeWeight: undefined,
    },
  });

  const isSearching = searchValue.trim().length > 0;
  const showKurtiResults = searchType === SEARCH_TYPES.DESIGN && isSearching;

  const handleSearch = (newValue: string) => {
    setSearchValue(newValue);
    setCurrentPage(1);
  };

  const handleSearchCancel = useCallback(() => {
    setSearchValue("");
    setCurrentPage(1);
  }, []);

  const handleImageSearch = async (base64Image: string) => {
    setIsImageSearchLoading(true);
    setIsSemanticSearch(false);
    setSearchType(SEARCH_TYPES.DESIGN);
    setSearchValue("🔍 Search by Image");
    setCurrentPage(1);

    try {
      const response = await axios.post("/api/kurti/search-by-image", {
        imageBase64: base64Image
      });

      if (response.data && response.data.success && Array.isArray(response.data.data)) {
        setKurtiData(response.data.data);
        toast.success("Found matching designs!");
      } else {
        toast.error("Failed to find matching designs");
      }
    } catch (error: any) {
      console.error("Image search failed:", error);
      const errMsg = error.response?.data?.error || error.message || "Failed to find matching designs";
      const hint = error.response?.data?.hint ? `\nHint: ${error.response.data.hint}` : "";
      toast.error(errMsg + hint, { duration: 6000 });
    } finally {
      setIsImageSearchLoading(false);
    }
  };

  const handleSortChange = useCallback((newSortType: string) => {
    setSortType(newSortType);
    setCurrentPage(1);
  }, []);

  const handleKurtiTypeChange = useCallback((newKurtiType: string) => {
    setKurtiTypeFilter(newKurtiType);
    setCurrentPage(1);
  }, []);

  const handleDeleteCategory = useCallback(async (categoryName: string) => {
    startTransition(() => {
      deleteCategory({ category: categoryName })
        .then((data: any) => {
          if (data.error) {
            toast.error(data.error);
            return;
          }
          if (data.success) {
            toast.success(data.success);
            setIsLoading(true);
          }
        })
        .catch(() => {
          toast.error("Something went wrong!");
        });
    });
  }, []);

  const handleKurtiDelete = useCallback(async (updatedData: Kurti[]) => {
    setKurtiData(updatedData);
    setIsLoading(true);
  }, []);

  const handleTypeUpdate = useCallback(
    async (categoryName: string, newType: string) => {
      setCategoryData(
        categoryList.map((cat) =>
          cat.name.toLowerCase() === categoryName.toLowerCase()
            ? { ...cat, type: newType }
            : cat
        )
      );
    },
    []
  );

  const handleSubmitCategory = useCallback(
    (values: z.infer<typeof categoryAddSchema>) => {
      startTransition(() => {
        categoryAddition({
          name: values.name.toUpperCase(),
          type: values.type.toUpperCase(),
          image: values.image,
          price: values.price,
          bigPrice: values.bigPrice
            ? parseFloat(values.bigPrice?.toString())
            : null,
          customerBigPrice: values.customerBigPrice
            ? parseFloat(values.customerBigPrice?.toString())
            : null,
          actualPrice: values.actualPrice
            ? parseFloat(values.actualPrice?.toString())
            : null,
          sellingPrice: values.sellingPrice
            ? parseFloat(values.sellingPrice?.toString())
            : null,
          customerPrice: values.customerPrice
            ? parseFloat(values.customerPrice?.toString())
            : null,
          kurtiType: values.kurtiType,
          mrpPercentage: values.mrpPercentage
            ? parseFloat(values.mrpPercentage?.toString())
            : null,
          weight: values.weight ?? null,
          bigSizeWeight: values.bigSizeWeight ?? null,
        })
          .then((data) => {
            if (data.error) {
              form.reset();
              toast.error(data.error);
              return;
            }
            if (data.success) {
              form.reset();
              toast.success(data.success);
              if (data.data) {
                const newCategory: Category = {
                  id: data.data.id,
                  name: data.data.name,
                  count: 0,
                  type: data.data.type || "",
                  totalItems: 0,
                  fullSetItems: 0,
                  sellingPrice: 0,
                  countTotal: 0,
                  actualPrice: 0,
                  customerPrice: data.data.customerPrice || undefined,
                  image: data.data.image || undefined,
                  isStockReady: true,
                  isVisibleForCustomer: (data.data as any).isVisibleForCustomer ?? true,
                  mrpPercentage: data.data.mrpPercentage || undefined,
                };
                setCategoryData([...categoryList, newCategory]);
              }
            }
          })
          .catch(() => toast.error("Something went wrong!"));
      });
    },
    [form]
  );

  const handleSearchTypeChange = useCallback((value: string) => {
    if (Object.values(SEARCH_TYPES).includes(value as SearchTypeValue)) {
      setSearchType(value as SearchTypeValue);
      setCurrentPage(1);
    }
  }, []);

  const handlePageChange = useCallback((page: number) => {
    setCurrentPage(page);
  }, []);

  const handleCategoryUpdate = (
    updatedCategory: Category,
    originalName: string
  ) => {
    setCategoryData(
      categoryList.map((cat) =>
        cat.name.toLowerCase() === originalName.toLowerCase()
          ? updatedCategory
          : cat
      )
    );
  };

  const PaginationComponent = ({
    currentPage,
    totalPages,
    onPageChange,
  }: {
    currentPage: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  }) => {
    const [goToPage, setGoToPage] = useState("");

    if (totalPages <= 1) return null;

    const getVisiblePages = (isMobile: boolean = false) => {
      // Reduce delta for mobile screens
      const delta = isMobile ? 1 : 2;
      const range = [];
      const rangeWithDots = [];

      for (
        let i = Math.max(2, currentPage - delta);
        i <= Math.min(totalPages - 1, currentPage + delta);
        i++
      ) {
        range.push(i);
      }

      if (currentPage - delta > 2) {
        rangeWithDots.push(1, "...");
      } else {
        rangeWithDots.push(1);
      }

      rangeWithDots.push(...range);

      if (currentPage + delta < totalPages - 1) {
        rangeWithDots.push("...", totalPages);
      } else {
        rangeWithDots.push(totalPages);
      }

      return rangeWithDots;
    };

    const handleGoToPage = () => {
      const pageNumber = parseInt(goToPage);
      if (pageNumber >= 1 && pageNumber <= totalPages) {
        onPageChange(pageNumber);
        setGoToPage("");
      }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
      if (e.key === "Enter") {
        handleGoToPage();
      }
    };

    return (
      <div className="flex flex-col items-center gap-3 sm:gap-4 w-full px-2">
        {/* Main Pagination - Desktop */}
        <div className="hidden sm:block">
          <Pagination>
            <PaginationContent>
              <PaginationItem>
                <PaginationPrevious
                  onClick={() => onPageChange(Math.max(1, currentPage - 1))}
                  className={
                    currentPage === 1
                      ? "pointer-events-none opacity-50"
                      : "cursor-pointer"
                  }
                />
              </PaginationItem>

              {getVisiblePages(false).map((page, index) => (
                <PaginationItem key={index}>
                  {page === "..." ? (
                    <PaginationEllipsis />
                  ) : (
                    <PaginationLink
                      onClick={() => onPageChange(page as number)}
                      isActive={currentPage === page}
                      className="cursor-pointer"
                    >
                      {page}
                    </PaginationLink>
                  )}
                </PaginationItem>
              ))}

              <PaginationItem>
                <PaginationNext
                  onClick={() =>
                    onPageChange(Math.min(totalPages, currentPage + 1))
                  }
                  className={
                    currentPage === totalPages
                      ? "pointer-events-none opacity-50"
                      : "cursor-pointer"
                  }
                />
              </PaginationItem>
            </PaginationContent>
          </Pagination>
        </div>

        {/* Mobile Pagination - Simplified */}
        <div className="sm:hidden flex items-center justify-between w-full max-w-xs">
          <Button
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            disabled={currentPage === 1}
            size="sm"
            variant="outline"
            className="flex items-center gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            <span className="hidden xs:inline">Prev</span>
          </Button>

          <div className="flex items-center gap-1">
            {getVisiblePages(true).map((page, index) => (
              <div key={index}>
                {page === "..." ? (
                  <span className="px-1 text-gray-400">...</span>
                ) : (
                  <Button
                    onClick={() => onPageChange(page as number)}
                    size="sm"
                    variant={currentPage === page ? "default" : "ghost"}
                    className="w-8 h-8 p-0 text-sm"
                  >
                    {page}
                  </Button>
                )}
              </div>
            ))}
          </div>

          <Button
            onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            disabled={currentPage === totalPages}
            size="sm"
            variant="outline"
            className="flex items-center gap-1"
          >
            <span className="hidden xs:inline">Next</span>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>

        {/* Page Info - Always visible but responsive */}
        <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-sm w-full max-w-md">
          {/* Current page indicator - Mobile only */}
          <div className="sm:hidden text-center text-gray-600 text-xs">
            Page {currentPage} of {totalPages}
          </div>

          {/* Go to page input */}
          <div className="flex items-center gap-2 flex-wrap justify-center">
            <span className="text-gray-600 text-xs sm:text-sm whitespace-nowrap">
              Go to:
            </span>
            <Input
              type="number"
              min="1"
              max={totalPages}
              value={goToPage}
              onChange={(e) => setGoToPage(e.target.value)}
              onKeyDown={handleKeyPress}
              placeholder="Page"
              className="w-16 sm:w-20 h-7 sm:h-8 text-center text-xs sm:text-sm"
            />
            <Button
              onClick={handleGoToPage}
              disabled={
                !goToPage ||
                parseInt(goToPage) < 1 ||
                parseInt(goToPage) > totalPages
              }
              size="sm"
              variant="outline"
              className="h-7 sm:h-8 px-2 sm:px-3 text-xs sm:text-sm"
            >
              Go
            </Button>
            <span className="text-gray-500 text-xs sm:text-sm whitespace-nowrap hidden sm:inline">
              of {totalPages}
            </span>
          </div>
        </div>
      </div>
    );
  };

  // function downloadCSV(data: Category[]) {
  //   if (!data.length) return;

  //   const headers: (keyof Category)[] = [
  //     "name",
  //     "count",
  //     "type",
  //     "totalItems",
  //     "sellingPrice",
  //     "actualPrice",
  //     "image",
  //   ];

  //   const csv = [
  //     headers.join(","), // header row
  //     ...data.map((row) =>
  //       headers
  //         .map((field) =>
  //           row[field] === null || row[field] === undefined
  //             ? ""
  //             : `"${String(row[field]).replace(/"/g, '""')}"`
  //         )
  //         .join(",")
  //     ),
  //   ].join("\n");

  //   const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  //   const url = URL.createObjectURL(blob);
  //   const a = document.createElement("a");
  //   a.href = url;
  //   a.download = "items.csv";
  //   a.click();
  //   URL.revokeObjectURL(url);
  // }

  const downloadCSV = async () => {
    setIsGenerating(true);
    const csvToastId = toast.loading("Generating your CSV file...");
    try {
      const response = await fetch("/api/category", {
        method: "POST",
      });

      if (!response.ok) throw new Error("Failed to fetch CSV");

      const blob = await response.blob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "categories.csv";
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Error downloading CSV:", error);
    } finally {
      toast.dismiss(csvToastId);
      setIsGenerating(false);
    }
  };

  const downloadCategoryImagesAndVideos = async (categoryName: string) => {
    setDownloadLoading(true);
    try {
      const kurtiData = await fetchKurtiByCategory(categoryName);

      const categoryKurtis = kurtiData.data.filter((kurti) => {
        // Basic filters
        const matchesCategory =
          kurti.category.toLowerCase() === categoryName.toLowerCase();
        const notDeleted = !kurti.isDeleted;

        // Check if kurti has available sizes (not reserved)
        const hasAvailableSizes =
          kurti.sizes &&
          kurti.sizes.length > 0 &&
          kurti.sizes.some((size: any) => {
            // Calculate available quantity (total - reserved)
            // const reservedQuantity = kurti.reservedSizes
            //   ?.find(reserved => reserved.size === size.size)?.quantity || 0;
            // const availableQuantity = size.quantity - reservedQuantity;
            return size.quantity > 0;
          });

        return matchesCategory && notDeleted && hasAvailableSizes;
      });

      console.log(
        "🚀 ~ downloadCategoryImagesAndVideos ~ categoryKurtis:",
        categoryKurtis
      );

      if (categoryKurtis.length === 0) {
        toast.error("No items found in this category with available sizes");
        return;
      }

      const mediaUrls: any = [];

      // Helper function to find blocks and generate watermark texts for each kurti
      const findBlocks = async (kurti: Kurti) => {
        let selectSizes: string[] = [
          "XS",
          "S",
          "M",
          "L",
          "XL",
          "XXL",
          "3XL",
          "4XL",
          "5XL",
          "6XL",
          "7XL",
          "8XL",
          "9XL",
          "10XL",
        ];

        let sizesArray: any[] = kurti.sizes.filter((size) => {
          // Only include sizes that have available quantity (after reservations)
          // const reservedQuantity = kurti.reservedSizes
          //   ?.find(reserved => reserved.size === size.size)?.quantity || 0;
          // const availableQuantity = size.quantity - reservedQuantity;
          return size.quantity > 0;
        });

        sizesArray.sort(
          (a, b) => selectSizes.indexOf(a.size) - selectSizes.indexOf(b.size)
        );

        let ele = [];
        let blocks: string = ``;

        for (let i = 0; i < sizesArray.length; i++) {
          ele.push(selectSizes.indexOf(sizesArray[i].size.toUpperCase()));
          if (selectSizes.indexOf(sizesArray[i].size.toUpperCase()) > 0) {
            ele.push(selectSizes.indexOf(sizesArray[i].size.toUpperCase()) - 1);
          }
        }

        ele.sort((a, b) => a - b);

        for (let i = 0; i < ele.length; i++) {
          if (i === 0 || ele[i] !== ele[i - 1]) {
            blocks += `\u2063  ${selectSizes[ele[i]]}`;
          }
        }

        let url = process.env.NEXT_PUBLIC_SERVER_URL + `/genImg?text=${blocks}`;
        const res = await axios.get(url);

        let url2 =
          process.env.NEXT_PUBLIC_SERVER_URL +
          `/genImg2?text=${kurti.code.toUpperCase()}`;
        const res2 = await axios.get(url2);

        return { leftText: res.data, rightText: res2.data };
      };

      // Helper function to apply watermark to image and return blob
      const applyWatermarkToImage = async (
        imageSrc: string,
        rightText: string,
        leftText: string
      ): Promise<Blob> => {
        return new Promise((resolve, reject) => {
          const img = new Image();
          img.crossOrigin = "anonymous";

          img.onload = async () => {
            try {
              // Store original dimensions
              const originalWidth = img.naturalWidth;
              const originalHeight = img.naturalHeight;

              // Create canvas with exact original dimensions
              const canvas = document.createElement("canvas");
              const ctx = canvas.getContext("2d");
              canvas.width = originalWidth;
              canvas.height = originalHeight;

              // Draw original image first
              ctx?.drawImage(img, 0, 0, originalWidth, originalHeight);

              // Create watermark images
              const rightWatermarkImg = new Image();
              const leftWatermarkImg = new Image();

              let watermarksLoaded = 0;
              const checkWatermarksLoaded = () => {
                watermarksLoaded++;
                if (watermarksLoaded === 2) {
                  // Draw watermarks on canvas
                  if (ctx) {
                    // Right watermark (top-right)
                    const rightWatermarkWidth = originalWidth / 10;
                    const rightWatermarkHeight = originalHeight / 27;
                    ctx.drawImage(
                      rightWatermarkImg,
                      originalWidth - rightWatermarkWidth - 10, // 10px padding from right
                      10, // 10px padding from top
                      rightWatermarkWidth,
                      rightWatermarkHeight
                    );

                    // Left watermark (top-left)
                    const leftWatermarkWidth = originalWidth / 6;
                    const leftWatermarkHeight = originalHeight / 16;
                    ctx.drawImage(
                      leftWatermarkImg,
                      10, // 10px padding from left
                      10, // 10px padding from top
                      leftWatermarkWidth,
                      leftWatermarkHeight
                    );
                  }

                  // Convert to blob with high quality
                  canvas.toBlob(
                    (blob) => {
                      if (blob) {
                        resolve(blob);
                      } else {
                        reject(
                          new Error(
                            "Failed to convert watermarked image to blob"
                          )
                        );
                      }
                    },
                    "image/jpeg",
                    0.95 // Higher quality
                  );
                }
              };

              rightWatermarkImg.onload = checkWatermarksLoaded;
              leftWatermarkImg.onload = checkWatermarksLoaded;

              rightWatermarkImg.onerror = () =>
                reject(new Error("Failed to load right watermark"));
              leftWatermarkImg.onerror = () =>
                reject(new Error("Failed to load left watermark"));

              rightWatermarkImg.src = rightText;
              leftWatermarkImg.src = leftText;
            } catch (error) {
              reject(error);
            }
          };

          img.onerror = () => reject(new Error("Failed to load image"));
          img.src = imageSrc;
        });
      };

      // Collect all media URLs with watermark data for images
      for (const kurti of categoryKurtis) {
        // Get watermark texts for this kurti
        const watermarkTexts = await findBlocks(kurti);

        // Add images with watermark info
        if (kurti.images && Array.isArray(kurti.images)) {
          kurti.images.forEach((imageObj: any) => {
            if (imageObj.url && !imageObj.is_hidden) {
              mediaUrls.push({
                url: imageObj.url,
                filename: `${kurti.code}_image_${imageObj.id}.jpg`,
                kurtiCode: kurti.code,
                type: "image",
                watermarkTexts: watermarkTexts, // Add watermark texts
              });
            }
          });
        }

        // Add videos (no watermark needed)
        if (kurti.videos && Array.isArray(kurti.videos)) {
          kurti.videos.forEach((videoObj: any) => {
            if (videoObj.url && !videoObj.is_hidden) {
              // Better extension extraction
              const getVideoExtension = (url: string): string => {
                try {
                  // Remove query parameters
                  const urlWithoutParams = url.split("?")[0];
                  const parts = urlWithoutParams.split(".");

                  if (parts.length > 1) {
                    const ext = parts.pop()?.toLowerCase();
                    // Validate common video extensions
                    const validExtensions = [
                      "mp4",
                      "avi",
                      "mov",
                      "mkv",
                      "wmv",
                      "flv",
                      "webm",
                      "m4v",
                    ];
                    if (ext && validExtensions.includes(ext)) {
                      return ext;
                    }
                  }

                  // Default to mp4 if no valid extension found
                  return "mp4";
                } catch (error) {
                  return "mp4";
                }
              };

              const extension = getVideoExtension(videoObj.url);

              mediaUrls.push({
                url: videoObj.url,
                filename: `${kurti.code}_video_${videoObj.id}.${extension}`,
                kurtiCode: kurti.code,
                type: "video",
              });
            }
          });
        }
      }

      if (mediaUrls.length === 0) {
        toast.error("No media files found in this category");
        return;
      }

      const loadingToast = toast.loading(
        `Processing ${mediaUrls.length} files...`
      );

      const zip = new JSZip();

      const downloadPromises = mediaUrls.map(
        async (mediaInfo: any, index: number) => {
          try {
            toast.loading(
              `Processing ${mediaInfo.type} ${index + 1}/${
                mediaUrls.length
              }...`,
              {
                id: loadingToast,
              }
            );

            if (mediaInfo.type === "image") {
              // Apply watermark to images
              const watermarkedBlob = await applyWatermarkToImage(
                mediaInfo.url,
                mediaInfo.watermarkTexts.rightText,
                mediaInfo.watermarkTexts.leftText
              );

              zip.file(mediaInfo.filename, watermarkedBlob);
              return true;
            } else if (mediaInfo.type === "video") {
              // Download videos directly (no watermark)
              const response = await fetch(mediaInfo.url);
              if (!response.ok) {
                console.warn(`Failed to download file: ${mediaInfo.url}`);
                return null;
              }

              const blob = await response.blob();
              zip.file(mediaInfo.filename, blob);
              return true;
            }

            return null;
          } catch (error) {
            console.error(
              `Error processing ${mediaInfo.type} ${mediaInfo.url}:`,
              error
            );
            return null;
          }
        }
      );

      const results = await Promise.all(downloadPromises);
      const successCount = results.filter((result) => result !== null).length;

      if (successCount === 0) {
        toast.dismiss(loadingToast);
        toast.error("Failed to process any files");
        return;
      }

      toast.loading("Generating zip file...", {
        id: loadingToast,
      });

      const zipBlob = await zip.generateAsync({ type: "blob" });

      toast.loading("Starting download...", {
        id: loadingToast,
      });

      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${categoryName}_media_${
        new Date().toISOString().split("T")[0]
      }.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      toast.dismiss(loadingToast);
      toast.success(
        `Downloaded ${successCount} files successfully with watermarks!`
      );
    } catch (error) {
      console.error("Error creating zip file:", error);
      toast.error("Failed to create zip file");
    } finally {
      setDownloadLoading(false);
    }
  };

  const handleGeneratePDF = async (categoryCode: string) => {
    if (!categoryCode.trim()) {
      alert("Please enter a category code");
      return;
    }

    setIsGenerating(true);

    let pdfGenerateTost = toast.loading("Generating PDF...");

    try {
      const result = await generateCategoryPDF(categoryCode);

      if (result.success && result.pdfData) {
        // Create blob from base64 data
        const binaryString = atob(result.pdfData);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        const blob = new Blob([bytes], { type: "application/pdf" });
        const url = URL.createObjectURL(blob);

        // Create download link
        const link = document.createElement("a");
        link.href = url;
        link.download = result.filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);

        // Clean up
        URL.revokeObjectURL(url);
      } else {
        alert(result.error || "Failed to generate PDF");
      }
    } catch (error) {
      console.error("Error:", error);
      alert("An error occurred while generating the PDF");
    } finally {
      setIsGenerating(false);
      toast.dismiss(pdfGenerateTost);
    }
  };

  const handleClearStock = async (
    categoryCode: string,
    password: string,
    location?: StockLocation
  ): Promise<{ success?: boolean; error?: string }> => {
    if (!categoryCode.trim()) {
      toast.error("Please enter a category code");
      return { error: "Please enter a category code" };
    }

    if (!password.trim()) {
      toast.error("Please enter the password");
      return { error: "Please enter the password" };
    }

    const passToCheck = process.env.NEXT_PUBLIC_CLEAR_STOCK_PASSWORD;

    if (passToCheck !== password) {
      toast.error("Invalid password");
      return { error: "Invalid password" };
    }

    try {
      const data = await clearStockData(categoryCode, location);
      if (!data?.success) {
        toast.error(data?.error);
        return { error: data?.error };
      }
      if (data.success) {
        toast.success(("message" in data && data.message) || "Stock cleared successfully!");
        // Refresh the category data (a single-location clear keeps the rest)
        if (!location) {
          setCategoryData(
            categoryList.map((cat) =>
              cat.name.toLowerCase() === categoryCode.toLowerCase()
                ? { ...cat, countTotal: 0, isStockReady: false }
                : cat
            )
          );
        }
        setIsLoading(true);
        return { success: data.success };
      }
      return {};
    } catch (error) {
      toast.error("Something went wrong!");
      return { error: "Something went wrong!" };
    }
  };
  const SyncData = async () => {
    startTransition(async () => {
      try {
        const res = await syncCategoryData();
        if (res?.success) {
          toast.success("Stock ready successfully!");
        }
      } catch (err) {
        toast.error("Sync failed.");
      }
    });
  };
  const handleSetStockReady = async (
    categoryCode: string
  ): Promise<{ success?: boolean; error?: string }> => {
    try {
      const res = await setStockReady(categoryCode);
      if (res.success) {
        toast.success("Stock ready successfully!");
        setCategoryData(
          categoryList.map((cat) =>
            cat.name.toLowerCase() === categoryCode.toLowerCase()
              ? { ...cat, isStockReady: true }
              : cat
          )
        );
        setIsLoading(true);
        return { success: true };
      } else {
        toast.error(res.error || "Failed to set stock ready!");
        return { error: res.error || "Failed to set stock ready!" };
      }
    } catch (error) {
      toast.error("Something went wrong while setting stock ready!");
      return { error: "Something went wrong while setting stock ready!" };
    }
  };

  const handleToggleVisibility = async (categoryCode: string) => {
    try {
      const res = await toggleVisibilityForCustomer(categoryCode);
      if (res.success && res.data) {
        const isVisible = (res.data as any).isVisibleForCustomer ?? true;
        toast.success(
          `Category ${isVisible ? "made visible" : "hidden"} for customers successfully!`
        );
        setCategoryData(
          categoryList.map((cat) =>
            cat.code?.toLowerCase() === categoryCode.toLowerCase()
              ? { ...cat, isVisibleForCustomer: isVisible }
              : cat
          )
        );
        setIsLoading(true);
        return { success: true };
      } else {
        toast.error(res.error || "Failed to toggle visibility!");
        return { error: res.error || "Failed to toggle visibility!" };
      }
    } catch (error) {
      toast.error("Something went wrong while toggling visibility!");
      return { error: "Something went wrong while toggling visibility!" };
    }
  };

  const handleShareToReseller = (categoryName: string) => {
    const link = `https://reseller.radhebeautic.com/catalogue/${categoryName}/page/1`;
    navigator.clipboard.writeText(link)
      .then(() => {
        toast.success("Link copied to clipboard!");
      })
      .catch((err) => {
        console.error("Failed to copy link: ", err);
        toast.error("Failed to copy link");
      });
  };

  const CategoryCard = ({
    cat,
    index,
    currentPage,
    handleDeleteCategory,
    handleTypeUpdate,
    handleCategoryUpdate,
    isPending,
    setSelectedImage,
  }: {
    cat: Category;
    index: number;
    currentPage: number;
    handleDeleteCategory: (name: string) => void;
    handleTypeUpdate: (name: string, type: string) => void;
    handleCategoryUpdate: (category: Category, originalName: string) => void;
    isPending: boolean;
    setSelectedImage: (image: string) => void;
  }) => (
    <Card
      className={`w-full shadow-sm border hover:shadow-md transition-shadow ${
        cat.isStockReady ? "" : "bg-red-200"
      }`}
    >
      <CardContent className="p-4 flex flex-col">
        <div className="flex-shrink-0 flex gap-3 justify-between">
          <TableCell className="text-center">
            <img
              src={cat.image || "/images/no-image.png"}
              alt={cat.name}
              className="w-16 h-16 shrink-0 object-cover mx-auto cursor-pointer hover:opacity-80 transition-opacity"
              onClick={() => {
                if (cat.image && cat.image !== "") {
                  setSelectedImage(cat.image || "/images/no-image.png");
                }
              }}
            />
          </TableCell>
          <PermissionGate anyOf={CATALOGUE_ADMIN_ACTIONS}>
            <div className="flex gap-3 ml-2 items-center">
              <PermissionGate permission="catalogue.export"><div title="Download by size (no watermark)">
                <SizeSelectionModal
                  categoryName={cat.name}
                  trigger={
                    <Filter
                      role="button"
                      size={16}
                      className="text-purple-600 cursor-pointer hover:text-purple-800"
                    />
                  }
                />
              </div></PermissionGate>
              <Download
                role="img"
                size={0}
                className="hidden"
              />
              <PermissionGate permission="catalogue.export"><button
                type="button"
                title="Download media"
                className={`inline-flex items-center justify-center p-0.5 rounded hover:bg-gray-100 ${
                  downloadLoading && "pointer-events-none"
                }`}
                onClick={() => downloadCategoryImagesAndVideos(cat.name)}
                aria-label="Download media"
              >
                <Download
                  aria-hidden="true"
                  size={16}
                  className="text-green-600 hover:text-green-800"
                />
              </button></PermissionGate>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center justify-center rounded-md p-1 text-gray-700 hover:bg-gray-100"
                    aria-label="Open actions menu"
                  >
                    <MoreVertical size={18} />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <PermissionGate permission="catalogue.manageCategories">
                  <EditCategoryModal
                    category={cat}
                    onCategoryUpdate={(updatedCat) => {
                      handleCategoryUpdate(updatedCat, cat.name);
                    }}
                    trigger={
                      <DropdownMenuItem
                        className="cursor-pointer"
                        onSelect={(e) => e.preventDefault()}
                      >
                        <Edit className="mr-2 h-4 w-4 text-blue-600" />
                        Edit
                      </DropdownMenuItem>
                    }
                  />
                  </PermissionGate>
                  <PermissionGate permission="catalogue.export"><DropdownMenuItem
                    className="cursor-pointer"
                    disabled={isGenerating}
                    onSelect={() => {
                      if (cat.code) handleGeneratePDF(cat.code);
                    }}
                  >
                    <FileDownIcon className="mr-2 h-4 w-4 text-blue-600" />
                    Generate PDF
                  </DropdownMenuItem></PermissionGate>
                  <PermissionGate permission="catalogue.export"><DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() => handleShareToReseller(cat.name)}
                  >
                    <Share2 className="mr-2 h-4 w-4 text-blue-600" />
                    Share to Reseller
                  </DropdownMenuItem></PermissionGate>
                  <PermissionGate permission="tasks.create">
                    <CreateTaskDialog
                      scope="CATEGORY"
                      category={cat.name}
                      trigger={
                        <DropdownMenuItem
                          className="cursor-pointer"
                          onSelect={(e) => e.preventDefault()}
                        >
                          <ClipboardList className="mr-2 h-4 w-4 text-blue-600" />
                          Create task
                        </DropdownMenuItem>
                      }
                    />
                  </PermissionGate>
                  <DropdownMenuSeparator />
                  <PermissionGate permission="catalogue.manageCategories"><DropdownMenuItem
                    className="cursor-pointer"
                    onSelect={() => {
                      if (cat.code) handleToggleVisibility(cat.code);
                    }}
                  >
                    {cat.isVisibleForCustomer !== false ? (
                      <>
                        <Eye className="mr-2 h-4 w-4 text-blue-600" />
                        Hide for customer
                      </>
                    ) : (
                      <>
                        <EyeOff className="mr-2 h-4 w-4 text-gray-500" />
                        Show for customer
                      </>
                    )}
                  </DropdownMenuItem></PermissionGate>
                  <DropdownMenuSeparator />
                  <PermissionGate permission="catalogue.delete"><DialogDemo
                    isTriggerElement
                    dialogTrigger={
                      <DropdownMenuItem
                        className="cursor-pointer text-red-600 focus:text-red-600"
                        onSelect={(e) => e.preventDefault()}
                      >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete
                      </DropdownMenuItem>
                    }
                    dialogTitle="Delete Category"
                    dialogDescription="Delete the category"
                  >
                    <div>
                      <h1>Delete Category</h1>
                      <h3>
                        Are you sure you want to delete category "{cat.name}"?
                      </h3>
                    </div>
                    <Button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteCategory(cat.name)}
                    >
                      Delete
                    </Button>
                  </DialogDemo></PermissionGate>
                  <PermissionGate permission="catalogue.delete">
                  <ClearStockModal
                    categoryCode={cat.code!}
                    categoryName={cat.name}
                    onClearStock={handleClearStock}
                    trigger={
                      <DropdownMenuItem
                        className="cursor-pointer text-red-600 focus:text-red-600"
                        onSelect={(e) => e.preventDefault()}
                      >
                        <LucidePaintbrush className="mr-2 h-4 w-4" />
                        Clear stock
                      </DropdownMenuItem>
                    }
                  />
                  </PermissionGate>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </PermissionGate>
        </div>
        <div className="flex items-start gap-4">
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between mb-2">
              <div>
                <h3 className="font-semibold text-base text-blue-800 truncate">
                  <Link href={`/catalogue/${cat.name.toLowerCase()}`}>
                    {cat.name}
                  </Link>
                </h3>
                <p className="text-sm text-gray-600 flex items-center gap-1">
                  <span className="font-medium">Type:</span> {cat.type}
                  <TypeEdit
                    categoryName={cat.name}
                    onUpdateType={handleTypeUpdate}
                    initialType={cat.type}
                  />
                </p>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3 text-sm">
              <PermissionGate permission="catalogue.viewStats">
                <div className="flex items-center gap-1">
                  <ShoppingBag size={14} className="text-blue-500" />
                  <span className="text-gray-600">Items:</span>
                  <span className="font-medium">{cat.totalItems}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Package size={14} className="text-green-500" />
                  <span className="text-gray-600">Pieces:</span>
                  <span className="font-medium">{cat.countTotal}</span>
                </div>
                <div className="flex items-center gap-1">
                  <Layers size={14} className="text-orange-500" />
                  <span className="text-gray-600">Full Sets:</span>
                  {cat.fullSetItems ? (
                    <FullSetModal
                      categoryName={cat.name}
                      count={cat.fullSetItems}
                      trigger={
                        <button
                          type="button"
                          className="font-medium text-orange-600 underline underline-offset-2"
                        >
                          {cat.fullSetItems}
                        </button>
                      }
                    />
                  ) : (
                    <span className="font-medium">0</span>
                  )}
                </div>
              </PermissionGate>
              <div className="flex flex-col gap-1 col-span-2">
                {!hideResellerPrice && (
                  <div className="flex items-center gap-1">
                    <TrendingUp size={14} className="text-blue-500" />
                    <span className="text-gray-600">Reseller:</span>
                    <span className="font-medium text-blue-600">₹{cat.sellingPrice || 0}</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <TrendingUp size={14} className="text-green-500" />
                  <span className="text-gray-600">Customer:</span>
                  <span className="font-medium text-green-600">
                    ₹{hideResellerPrice ? cat.customerPrice || 0 : cat.customerPrice || cat.sellingPrice || 0}
                  </span>
                </div>
              </div>
              <PermissionGate permission="catalogue.edit">
                <div className="col-span-2">
                  <span className="text-gray-600">Weight:</span>{" "}
                  <span className="font-medium">
                    {cat.weight ? `${cat.weight} g` : "-"}
                    {cat.bigSizeWeight ? ` (Big size: ${cat.bigSizeWeight} g)` : ""}
                  </span>
                </div>
              </PermissionGate>
              <div className="flex items-center gap-4">
                Stock Ready: {cat.isStockReady ? "Yes" : "No"}
                <PermissionGate permission="catalogue.manageCategories">{!cat.isStockReady && (
                  <SetStockReadyModal
                    categoryCode={cat.code!}
                    categoryName={cat.name}
                    trigger={<Check color="red" className="cursor-pointer" />}
                    onSetStockReady={async (categoryCode) =>
                      handleSetStockReady(categoryCode)
                    }
                  />
                )}</PermissionGate>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  // if (catLoading || kurtiLoading) return <PageLoader loading={true} />;
  if (catError || kurtiError)
    return <div style={{ color: "red" }}>{catError || kurtiError}</div>;

  return (
    <Card className="rounded-none">
      <CardHeader className="flex py-3">
        <div className="flex flex-col sm:flex-row justify-between items-center gap-2">
          <p className="text-2xl font-semibold text-center">👜 Catalogue</p>
          <div>
            <SheetDemo
              sheetTrigger="+ Add Category"
              sheetTitle="New Category Addition"
              sheetDescription="Give category name and click add category"
              bgColor="default"
            >
              <Form {...form}>
                <form className="space-y-6 max-h-[80vh] overflow-y-auto pr-2">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Category</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            disabled={isPending}
                            placeholder="Enter category name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Type</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            disabled={isPending}
                            placeholder="Enter category type"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="kurtiType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Kurti Type</FormLabel>
                        <FormControl>
                          <Select
                            onValueChange={field.onChange}
                            value={field.value}
                            disabled={isPending}
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Select kurti type" />
                            </SelectTrigger>
                            <SelectContent>
                              {kurtiTypeOptions.map((t) => (
                                <SelectItem key={t.key} value={t.key}>
                                  {t.name}{t.isHidden ? " (hidden)" : ""}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="actualPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Actual price</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter price of big size"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="sellingPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Selling price (Reseller)</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter selling price for reseller"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="customerPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Customer price</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter customer price"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bigPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Big price</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter price of big size"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="customerBigPrice"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Customer Big price</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter customer big price"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="weight"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Weight (grams)</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const num = parseInt(e.target.value, 10);
                              field.onChange(isNaN(num) ? undefined : num);
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Weight of one piece, normal size"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="bigSizeWeight"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Big size weight (grams)</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="numeric"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const num = parseInt(e.target.value, 10);
                              field.onChange(isNaN(num) ? undefined : num);
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Weight of one piece, 3XL and up"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="mrpPercentage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>MRP In percentage (%)</FormLabel>
                        <FormControl>
                          <Input
                            type="text"
                            inputMode="decimal"
                            value={field.value !== undefined && field.value !== null ? String(field.value) : ""}
                            onChange={(e) => {
                              const value = e.target.value;
                              if (value === "" || value === null) {
                                field.onChange(undefined);
                              } else {
                                const numValue = parseFloat(value);
                                if (!isNaN(numValue)) {
                                  field.onChange(numValue);
                                } else {
                                  field.onChange(undefined);
                                }
                              }
                            }}
                            onBlur={field.onBlur}
                            disabled={isPending}
                            placeholder="Enter MRP percentage (default 30)"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="image"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Image (Optional)</FormLabel>
                        <FormControl>
                          <ImageUpload2
                            images={field.value ? [field.value] : []}
                            singleFile
                            onImageChange={(data) => {
                              const url = data[0]?.url;
                              field.onChange(url && url.trim() !== "" ? url : undefined);
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="button"
                    disabled={isPending}
                    onClick={form.handleSubmit(handleSubmitCategory)}
                  >
                    Add Category
                  </Button>
                </form>
              </Form>
            </SheetDemo>
            <Button
              type="button"
              className="sm:ml-2"
              disabled={isGenerating}
              onClick={() => downloadCSV()}
            >
              Download CSV
            </Button>
            <Button
              type="button"
              className="sm:ml-2"
              disabled={isGenerating}
              onClick={() => SyncData()}
            >
              {isPending ? "Syncing..." : "Sync"}
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <div className="pb-2">
          <div className="flex flex-col sm:flex-row justify-center mb-2 gap-4">
            <div className="sm:w-[25%]">
              <h2 className="scroll-m-20 text-sm font-semibold tracking-tight first:mt-0">
                Select search type
              </h2>
              <Select onValueChange={handleSearchTypeChange} value={searchType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Search Field Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEARCH_TYPES.DESIGN}>
                    Search Design
                  </SelectItem>
                  <SelectItem value={SEARCH_TYPES.CATEGORY}>
                    Search Category
                  </SelectItem>
                  <SelectItem value={SEARCH_TYPES.PRICE}>
                    Search Price
                  </SelectItem>
                  <SelectItem value={SEARCH_TYPES.TYPE}>Search Type</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="sm:w-[25%]">
              <h2 className="scroll-m-20 text-sm font-semibold tracking-tight first:mt-0">
                Select sort type
              </h2>
              <Select onValueChange={handleSortChange} value={sortType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select Sort Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SORT_TYPES.PRICE_HIGH_TO_LOW}>
                    Sort By Price High to Low
                  </SelectItem>
                  <SelectItem value={SORT_TYPES.PRICE_LOW_TO_HIGH}>
                    Sort By Price Low to High
                  </SelectItem>
                  <SelectItem value={SORT_TYPES.PIECE_COUNT}>
                    Sort By Piece Count
                  </SelectItem>
                  <SelectItem value={SORT_TYPES.NAME}>Sort By Name</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="sm:w-[25%]">
              <h2 className="scroll-m-20 text-sm font-semibold tracking-tight first:mt-0">
                Filter by Kurti Type
              </h2>
              <Select
                onValueChange={handleKurtiTypeChange}
                value={kurtiTypeFilter}
              >
                <SelectTrigger>
                  <SelectValue placeholder="All Kurti Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Kurti Types</SelectItem>
                  {kurtiTypes.map((kurtiType) => (
                    <SelectItem key={kurtiType.key} value={kurtiType.key}>
                      {kurtiType.value}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="sm:w-[25%] mt-auto">
              <SearchBar
                value={searchValue}
                onChange={handleSearch}
                onCancelResearch={handleSearchCancel}
                onImageSearch={handleImageSearch}
                isImageLoading={isImageSearchLoading}
                isSemanticSearch={isSemanticSearch}
                onToggleSemanticSearch={handleToggleSemanticSearch}
                isTextSearchLoading={isTextSearchLoading}
                width="100%"
                style={{
                  backgroundColor: "#fff",
                  border: "1px solid #ccc",
                  maxWidth: "400px",
                  marginTopL: "auto",
                }}
              />
            </div>
          </div>
        </div>

        {!isSearching && (
          <div className="bg-gray-200 px-4 py-1 rounded-lg">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-center">
              <div className="flex items-center gap-5">
                <p className="text-sm text-gray-600">Total Items:</p>
                <p className="text-base font-bold text-blue-600">
                  {categoryStates.totalItems}
                </p>
              </div>
              <div className="flex items-center gap-5">
                <p className="text-sm text-gray-600">Total Pieces:</p>
                <p className="text-base font-bold text-green-600">
                  {categoryStates.totalPices}
                </p>
              </div>
              <div className="flex items-center gap-5">
                <p className="text-sm text-gray-600">Total Full Sets:</p>
                <FullSetModal
                  count={categoryStates.totalFullSets}
                  trigger={
                    <button
                      type="button"
                      title="View all full set designs"
                      className="text-base font-bold text-orange-600 underline underline-offset-2 hover:text-orange-800 cursor-pointer"
                    >
                      {categoryStates.totalFullSets}
                    </button>
                  }
                />
              </div>
              <div className="flex items-center gap-5">
                <p className="text-sm text-gray-600">Total Stock Value:</p>
                <p className="text-base font-bold text-purple-600">
                  ₹{categoryStates.totalStockPrice.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        )}
        {catLoading || kurtiLoading ? (
          <div className="flex-col gap-6 flex">
            {showKurtiResults ? (
              <div className="w-full flex flex-row justify-center flex-wrap gap-3">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <KurtiCardSkeleton key={idx} />
                ))}
              </div>
            ) : (
              <>
                <div className="hidden sm:block">
                  <Table className="bg-white rounded-xl shadow-xs border">
                    <TableHeader>
                      <TableRow className="bg-gray-50 border-b">
                        {Array.from({ length: 12 }).map((_, i) => (
                          <TableHead key={i} className="text-center font-bold">
                            <Skeleton className="h-6 w-16 bg-gray-200 mx-auto rounded animate-pulse" />
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {Array.from({ length: 10 }).map((_, idx) => (
                        <TableRow key={idx} className="border-b">
                          {Array.from({ length: 12 }).map((_, col) => (
                            <TableCell key={col} className="p-4 text-center">
                              {col === 2 ? (
                                <Skeleton className="h-16 w-16 bg-gray-200 mx-auto rounded animate-pulse" />
                              ) : (
                                <Skeleton className="h-6 w-20 bg-gray-200 mx-auto rounded animate-pulse" />
                              )}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="sm:hidden flex flex-col gap-3">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <div key={idx} className="bg-white border border-gray-150 rounded-2xl p-4 flex gap-3 shadow-xs">
                      <Skeleton className="h-16 w-16 bg-gray-200 rounded-lg shrink-0 animate-pulse" />
                      <div className="space-y-2 flex-grow">
                        <Skeleton className="h-5 w-24 bg-gray-200 rounded animate-pulse" />
                        <Skeleton className="h-4 w-40 bg-gray-200 rounded animate-pulse" />
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {showKurtiResults ? (
              <>
                {/* <div className="mb-4 text-center">
                  <p className="text-sm text-gray-600">
                    Showing {kurtiList.length} of {kurtiPagination?.total}{" "}
                    designs
                    {searchValue && ` for "${searchValue}"`}
                  </p>
                </div> */}
                <CardContent className="w-full flex flex-row justify-center flex-wrap gap-3">
                  {kurtiList.map((data, i) => (
                    <KurtiPicCard
                      data={data}
                      key={`${data.id}-${i}`}
                      onKurtiDelete={handleKurtiDelete}
                      showLocationStock
                    />
                  ))}
                </CardContent>
                {kurtiPagination?.totalPages &&
                  kurtiPagination?.totalPages > 1 && (
                    <div className="flex justify-center mt-4">
                      <PaginationComponent
                        currentPage={currentPage}
                        totalPages={kurtiPagination.totalPages}
                        onPageChange={handlePageChange}
                      />
                    </div>
                  )}
              </>
            ) : (
              <>
                {/* <div className="mb-4 text-center">
                  <p className="text-sm text-gray-600">
                    Showing {categoryList.length} of {categoryPagination?.total}{" "}
                    categories
                    {searchValue && ` for "${searchValue}"`}
                  </p>
                </div> */}
                <div className="flex-col gap-2 hidden sm:flex">
                  <Table>
                    <TableCaption>List of all categories</TableCaption>
                    <TableHeader>
                      <TableRow className="text-black">
                        <TableHead className="text-center font-bold text-base">
                          Sr.
                        </TableHead>
                        <TableHead className="text-center font-bold text-base">
                          Category
                        </TableHead>
                        <TableHead className="text-center font-bold text-base">
                          Image
                        </TableHead>
                        <TableHead className="text-center font-bold text-base">
                          Type
                        </TableHead>
                        <TableHead className="text-center font-bold text-base">
                          Kurti Type
                        </TableHead>
                        <PermissionGate permission="catalogue.viewStats">
                          <TableHead className="text-center font-bold text-base">
                            Total Items
                          </TableHead>
                          <TableHead className="text-center font-bold text-base">
                            Total Pieces
                          </TableHead>
                          <TableHead
                            className="text-center font-bold text-base"
                            title="Designs having stock in all of M, L, XL, XXL"
                          >
                            Full Set Items
                          </TableHead>
                        </PermissionGate>
                        <TableHead className="text-center font-bold text-base">
                          Reseller/Customer Price
                        </TableHead>
                        <TableHead className="text-center font-bold text-base">
                          Wallet Discount
                        </TableHead>
                        <PermissionGate permission="catalogue.edit">
                          <TableHead className="text-center font-bold text-base">
                            Weight
                          </TableHead>
                        </PermissionGate>
                        <PermissionGate anyOf={CATALOGUE_ADMIN_ACTIONS}>
                          <TableHead className="text-center font-bold text-base">
                            Actions
                          </TableHead>
                          <TableHead className="text-center font-bold text-base">
                            Stock Ready
                          </TableHead>
                        </PermissionGate>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {categoryList.map((cat, idx) => (
                        <TableRow
                          key={`category-${cat.name}-${idx}`}
                          className={`${cat.isStockReady ? "" : "!bg-red-200"}`}
                        >
                          <TableCell className="text-center">
                            {(currentPage - 1) * ITEMS_PER_PAGE + idx + 1}
                          </TableCell>
                          <TableCell className="text-center text-blue-800 font-bold cursor-pointer">
                            <Link href={`/catalogue/${cat.name.toLowerCase()}`}>
                              {cat.name}
                            </Link>
                          </TableCell>
                          <TableCell className="text-center">
                            <img
                              src={cat.image || "/images/no-image.png"}
                              alt={cat.name}
                              className="w-16 h-16 shrink-0 object-cover mx-auto cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => {
                                if (cat.image && cat.image !== "") {
                                  setSelectedImage(
                                    cat.image || "/images/no-image.png"
                                  );
                                }
                              }}
                            />
                          </TableCell>
                          <TableCell className="text-center font-bold">
                            {cat.type}
                            {/* <TypeEdit
                          categoryName={cat.name}
                          onUpdateType={handleTypeUpdate}
                          initialType={cat.type}
                        /> */}
                          </TableCell>
                          <TableCell className="text-center font-bold">
                            {kurtiTypes.find((kt) => kt.key === cat.kurtiType)
                              ?.value || ""}
                          </TableCell>

                          <PermissionGate permission="catalogue.viewStats">
                            <TableCell className="text-center">
                              {cat.totalItems}
                            </TableCell>
                            <TableCell className="text-center">
                              {cat.countTotal}
                            </TableCell>
                            <TableCell className="text-center font-semibold text-orange-600">
                              {cat.fullSetItems ? (
                                <FullSetModal
                                  categoryName={cat.name}
                                  count={cat.fullSetItems}
                                  trigger={
                                    <button
                                      type="button"
                                      title="View full set designs"
                                      className="underline underline-offset-2 hover:text-orange-800 cursor-pointer"
                                    >
                                      {cat.fullSetItems}
                                    </button>
                                  }
                                />
                              ) : (
                                0
                              )}
                            </TableCell>
                          </PermissionGate>
                          <TableCell className="text-center">
                            <div className="flex flex-col gap-1 items-center">
                              {!hideResellerPrice && (
                                <div className="text-blue-600 font-semibold">
                                  Reseller: ₹{cat.sellingPrice || 0}
                                </div>
                              )}
                              <div className="text-green-600 font-semibold">
                                Customer: ₹
                                {hideResellerPrice
                                  ? cat.customerPrice || 0
                                  : cat.customerPrice || cat.sellingPrice || 0}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-center">
                            {cat.walletDiscount || 0}
                          </TableCell>
                          <PermissionGate permission="catalogue.edit">
                            <TableCell className="text-center whitespace-nowrap">
                              <div>{cat.weight ? `${cat.weight} g` : "-"}</div>
                              {cat.bigSizeWeight ? (
                                <div className="text-xs text-gray-500">
                                  Big size: {cat.bigSizeWeight} g
                                </div>
                              ) : null}
                            </TableCell>
                          </PermissionGate>
                          <PermissionGate anyOf={CATALOGUE_ADMIN_ACTIONS}>
                            <TableCell className="text-center">
                              <div className="flex justify-center items-center gap-3">
                                {/* Keep outside per request */}
                                <PermissionGate permission="catalogue.export"><div title="Download by size (no watermark)">
                                  <SizeSelectionModal
                                    categoryName={cat.name}
                                    trigger={
                                      <Filter
                                        role="button"
                                        size={20}
                                        className="text-purple-600 cursor-pointer hover:text-purple-800"
                                      />
                                    }
                                  />
                                </div></PermissionGate>
                                <Download
                                  role="img"
                                  size={0}
                                  className="hidden"
                                />
                                <PermissionGate permission="catalogue.export"><button
                                  type="button"
                                  title="Download media"
                                  className={`inline-flex items-center justify-center p-0.5 rounded hover:bg-gray-100 ${
                                    downloadLoading && "pointer-events-none"
                                  }`}
                                  onClick={() =>
                                    downloadCategoryImagesAndVideos(cat.name)
                                  }
                                  aria-label="Download media"
                                >
                                  <Download
                                    aria-hidden="true"
                                    size={20}
                                    className="text-green-600 hover:text-green-800"
                                  />
                                </button></PermissionGate>

                                <DropdownMenu>
                                  <DropdownMenuTrigger asChild>
                                    <button
                                      type="button"
                                      className="inline-flex items-center justify-center rounded-md p-1 hover:bg-gray-100"
                                      aria-label="Open actions menu"
                                    >
                                      <MoreVertical size={18} />
                                    </button>
                                  </DropdownMenuTrigger>
                                  <DropdownMenuContent align="end">
                                    <PermissionGate permission="catalogue.manageCategories">
                                    <EditCategoryModal
                                      category={cat}
                                      onCategoryUpdate={(updatedCat) => {
                                        handleCategoryUpdate(updatedCat, cat.name);
                                      }}
                                      trigger={
                                        <DropdownMenuItem
                                          className="cursor-pointer"
                                          onSelect={(e) => e.preventDefault()}
                                        >
                                          <Edit className="mr-2 h-4 w-4 text-blue-600" />
                                          Edit
                                        </DropdownMenuItem>
                                      }
                                    />
                                    </PermissionGate>
                                    <PermissionGate permission="catalogue.export"><DropdownMenuItem
                                      className="cursor-pointer"
                                      disabled={isGenerating}
                                      onSelect={() => {
                                        if (cat.code) handleGeneratePDF(cat.code);
                                      }}
                                    >
                                      <FileDownIcon className="mr-2 h-4 w-4 text-blue-600" />
                                      Generate PDF
                                    </DropdownMenuItem></PermissionGate>
                                    <PermissionGate permission="catalogue.export"><DropdownMenuItem
                                      className="cursor-pointer"
                                      onSelect={() => handleShareToReseller(cat.name)}
                                    >
                                      <Share2 className="mr-2 h-4 w-4 text-blue-600" />
                                      Share to Reseller
                                    </DropdownMenuItem></PermissionGate>
                                    <PermissionGate permission="tasks.create">
                                      <CreateTaskDialog
                                        scope="CATEGORY"
                                        category={cat.name}
                                        trigger={
                                          <DropdownMenuItem
                                            className="cursor-pointer"
                                            onSelect={(e) => e.preventDefault()}
                                          >
                                            <ClipboardList className="mr-2 h-4 w-4 text-blue-600" />
                                            Create task
                                          </DropdownMenuItem>
                                        }
                                      />
                                    </PermissionGate>
                                    <DropdownMenuSeparator />
                                    <PermissionGate permission="catalogue.manageCategories"><DropdownMenuItem
                                      className="cursor-pointer"
                                      onSelect={() => {
                                        if (cat.code) handleToggleVisibility(cat.code);
                                      }}
                                    >
                                      {cat.isVisibleForCustomer !== false ? (
                                        <>
                                          <Eye className="mr-2 h-4 w-4 text-blue-600" />
                                          Hide for customer
                                        </>
                                      ) : (
                                        <>
                                          <EyeOff className="mr-2 h-4 w-4 text-gray-500" />
                                          Show for customer
                                        </>
                                      )}
                                    </DropdownMenuItem></PermissionGate>
                                    <DropdownMenuSeparator />
                                    <PermissionGate permission="catalogue.delete"><DialogDemo
                                      isTriggerElement
                                      dialogTrigger={
                                        <DropdownMenuItem
                                          className="cursor-pointer text-red-600 focus:text-red-600"
                                          onSelect={(e) => e.preventDefault()}
                                        >
                                          <Trash2 className="mr-2 h-4 w-4" />
                                          Delete
                                        </DropdownMenuItem>
                                      }
                                      dialogTitle="Delete Category"
                                      dialogDescription="Delete the category"
                                    >
                                      <div>
                                        <h1>Delete Category</h1>
                                        <h3>
                                          Are you sure you want to delete category "
                                          {cat.name}"?
                                        </h3>
                                      </div>
                                      <Button
                                        type="button"
                                        disabled={isPending}
                                        onClick={() => handleDeleteCategory(cat.name)}
                                      >
                                        Delete
                                      </Button>
                                    </DialogDemo></PermissionGate>
                                    <PermissionGate permission="catalogue.delete">
                                    <ClearStockModal
                                      categoryCode={cat.code!}
                                      categoryName={cat.name}
                                      onClearStock={handleClearStock}
                                      trigger={
                                        <DropdownMenuItem
                                          className="cursor-pointer text-red-600 focus:text-red-600"
                                          onSelect={(e) => e.preventDefault()}
                                        >
                                          <LucidePaintbrush className="mr-2 h-4 w-4" />
                                          Clear stock
                                        </DropdownMenuItem>
                                      }
                                    />
                                    </PermissionGate>
                                  </DropdownMenuContent>
                                </DropdownMenu>
                              </div>
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-4">
                                {cat.isStockReady ? "Yes" : "No"}
                                <PermissionGate permission="catalogue.manageCategories">{!cat.isStockReady && (
                                  <SetStockReadyModal
                                    categoryCode={cat.code!}
                                    categoryName={cat.name}
                                    trigger={
                                      <Check
                                        color="red"
                                        className="cursor-pointer"
                                      />
                                    }
                                    onSetStockReady={async (categoryCode) =>
                                      handleSetStockReady(categoryCode)
                                    }
                                  />
                                )}</PermissionGate>
                              </div>
                            </TableCell>
                          </PermissionGate>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
                <div className="sm:hidden flex flex-col gap-3">
                  {categoryList.map((cat, idx) => (
                    <CategoryCard
                      key={`category-${cat.name}-${idx}`}
                      cat={cat}
                      index={idx}
                      currentPage={currentPage}
                      handleDeleteCategory={handleDeleteCategory}
                      handleTypeUpdate={handleTypeUpdate}
                      handleCategoryUpdate={handleCategoryUpdate}
                      isPending={isPending}
                      setSelectedImage={setSelectedImage}
                    />
                  ))}
                </div>
                {categoryPagination?.totalPages &&
                  categoryPagination.totalPages > 1 && (
                    <div className="flex justify-center mt-4">
                      <PaginationComponent
                        currentPage={currentPage}
                        totalPages={categoryPagination.totalPages}
                        onPageChange={handlePageChange}
                      />
                    </div>
                  )}
              </>
            )}
          </>
        )}
        {selectedImage && (
          <ImageModal
            src={selectedImage}
            alt="Category Image"
            onClose={() => setSelectedImage(null)}
          />
        )}
      </CardContent>
    </Card>
  );
};

const CatalogueListHelper = () => {
  return (
    <PermissionGate permission="catalogue.view">
      <ListPage />
    </PermissionGate>
  );
};

export default CatalogueListHelper;
