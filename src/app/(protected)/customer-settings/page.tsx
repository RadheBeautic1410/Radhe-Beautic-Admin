"use client"

import { useState, useEffect, useRef } from "react"
import { uploadImage, removeImage } from "@/src/lib/upload"
import {
  getHomepageSliders,
  addHomepageSlider,
  updateHomepageSlider,
  deleteHomepageSlider,
  type SliderPanel
} from "@/src/actions/customer-settings"
import { useCan } from "@/src/components/auth/permissions-provider"
import { Button } from "@/src/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/src/components/ui/card"
import { Input } from "@/src/components/ui/input"
import { Label } from "@/src/components/ui/label"
import { Image as ImageIcon, Trash2, Plus, RefreshCw, Pencil, Save, X } from "lucide-react"

const PANELS: { value: SliderPanel; label: string; description: string }[] = [
  { value: "customer", label: "Customer Storefront", description: "customer storefront homepage" },
  { value: "reseller", label: "Reseller Panel", description: "reseller panel home page" },
]

export default function CustomerSettingsPage() {
  const [panel, setPanel] = useState<SliderPanel>("customer")
  const [sliders, setSliders] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const panelInfo = PANELS.find((p) => p.value === panel)!

  // Form states for adding a new banner
  const [desktopFile, setDesktopFile] = useState<File | null>(null)
  const [mobileFile, setMobileFile] = useState<File | null>(null)
  const [title, setTitle] = useState("")
  const [subtitle, setSubtitle] = useState("")
  const [isUploading, setIsUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState("")

  // Edit mode: the banner being changed fills the same form. New files replace
  // its images; with no new file the current image stays.
  const canEdit = useCan("homepageSliders.edit")
  const [editing, setEditing] = useState<any | null>(null)
  const [removeMobile, setRemoveMobile] = useState(false)
  const formRef = useRef<HTMLDivElement>(null)

  const resetForm = () => {
    setEditing(null)
    setRemoveMobile(false)
    setDesktopFile(null)
    setMobileFile(null)
    setTitle("")
    setSubtitle("")
  }

  const startEdit = (slider: any) => {
    setEditing(slider)
    setRemoveMobile(false)
    setDesktopFile(null)
    setMobileFile(null)
    setTitle(slider.title || "")
    setSubtitle(slider.subtitle || "")
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  // Leaving the panel drops an edit in progress: the banner belongs to the other list.
  useEffect(() => {
    resetForm()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel])

  const loadData = async () => {
    setLoading(true)
    try {
      const s = await getHomepageSliders(panel)
      setSliders(s)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [panel])

  const handleUpdateSlider = async () => {
    const slider = editing
    setIsUploading(true)
    const uploaded: string[] = []
    try {
      const data: Parameters<typeof updateHomepageSlider>[1] = {
        title: title.trim() || null,
        subtitle: subtitle.trim() || null,
      }

      if (desktopFile) {
        setUploadProgress("Uploading new desktop banner...")
        const res = await uploadImage(desktopFile)
        uploaded.push(res.path)
        data.imageUrl = res.url
        data.imagePath = res.path
      }

      if (mobileFile) {
        setUploadProgress("Uploading new mobile banner...")
        const res = await uploadImage(mobileFile)
        uploaded.push(res.path)
        data.mobileUrl = res.url
        data.mobilePath = res.path
      } else if (removeMobile) {
        data.mobileUrl = null
        data.mobilePath = null
      }

      setUploadProgress("Saving changes...")
      const saveRes = await updateHomepageSlider(slider.id, data, panel)
      if (!saveRes.success) {
        await Promise.all(uploaded.map((p) => removeImage(p).catch(() => {})))
        alert(saveRes.error || "Failed to update slider banner.")
        return
      }

      // Saved: the replaced images are no longer used anywhere.
      const old: string[] = []
      if (desktopFile && slider.imagePath) old.push(slider.imagePath)
      if ((mobileFile || removeMobile) && slider.mobilePath) old.push(slider.mobilePath)
      await Promise.all(old.map((p) => removeImage(p).catch(() => {})))

      resetForm()
      loadData()
    } catch (err) {
      console.error(err)
      await Promise.all(uploaded.map((p) => removeImage(p).catch(() => {})))
      alert("Update failed. Please try again.")
    } finally {
      setIsUploading(false)
      setUploadProgress("")
    }
  }

  const handleAddSlider = async (e: React.FormEvent) => {
    e.preventDefault()
    if (editing) {
      await handleUpdateSlider()
      return
    }
    if (!desktopFile) {
      alert("Please select a desktop banner image.")
      return
    }

    setIsUploading(true)
    setUploadProgress("Uploading desktop banner...")

    try {
      // 1. Upload desktop image
      const desktopRes = await uploadImage(desktopFile)
      
      let mobileUrl = undefined
      let mobilePath = undefined

      // 2. Upload mobile image if provided
      if (mobileFile) {
        setUploadProgress("Uploading mobile banner...")
        const mobileRes = await uploadImage(mobileFile)
        mobileUrl = mobileRes.url
        mobilePath = mobileRes.path
      }

      // 3. Save Slider settings
      setUploadProgress("Saving slider details...")
      const saveRes = await addHomepageSlider({
        imageUrl: desktopRes.url,
        imagePath: desktopRes.path,
        mobileUrl,
        mobilePath,
        title: title || undefined,
        subtitle: subtitle || undefined
      }, panel)

      if (saveRes.success) {
        resetForm()
        loadData()
      } else {
        alert(saveRes.error || "Failed to add slider banner.")
      }
    } catch (err) {
      console.error(err)
      alert("Upload failed. Please try again.")
    } finally {
      setIsUploading(false)
      setUploadProgress("")
    }
  }

  const handleDeleteSlider = async (slider: any) => {
    if (!confirm("Are you sure you want to delete this slider banner?")) return

    try {
      // Remove from Firebase Storage
      if (slider.imagePath) {
        await removeImage(slider.imagePath)
      }
      if (slider.mobilePath) {
        await removeImage(slider.mobilePath)
      }

      // Remove from DB
      await deleteHomepageSlider(slider.id, panel)
      if (editing?.id === slider.id) resetForm()
      loadData()
    } catch (err) {
      console.error(err)
      alert("Failed to delete slider.")
    }
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-8 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Homepage Sliders Settings</h1>
          <p className="text-sm text-gray-500 mt-1">Configure responsive slider banners for the {panelInfo.description}.</p>
          <div className="mt-3 inline-flex rounded-lg border bg-white p-1">
            {PANELS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPanel(p.value)}
                disabled={isUploading}
                className={`px-4 py-1.5 text-sm font-semibold rounded-md transition-colors ${
                  panel === p.value ? "bg-pink-600 text-white" : "text-gray-600 hover:bg-gray-100"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <Button 
          variant="outline" 
          onClick={loadData}
          disabled={loading}
          className="flex items-center gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Reload Banners
        </Button>
      </div>

      {/* Recommended Image Size Guidelines Note */}
      <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl flex items-start gap-3">
        <span className="text-lg">📐</span>
        <div className="text-xs text-blue-700 leading-relaxed font-semibold">
          <p className="font-bold mb-1">Recommended Image Size Guidelines:</p>
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Desktop Image</strong>: <strong>2520px x 960px</strong> (21:8, wide) for laptops and widescreen monitors. Keep faces and products in the middle; the edges may be cropped.</li>
            <li><strong>Mobile Image (Optional)</strong>: <strong>1080px x 1350px</strong> (4:5, portrait) for phones. If left empty, the desktop image is used.</li>
          </ul>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-pink-600 mx-auto" />
          <p className="text-sm text-gray-400 mt-3 font-semibold">Loading storefront configurations...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Add Slider Banner Form */}
          <div className="lg:col-span-4 scroll-mt-20" ref={formRef}>
            <Card className={`shadow-sm ${editing ? "border-2 border-pink-400" : "border-gray-200"}`}>
              <CardHeader>
                <CardTitle className="text-lg">{editing ? "Edit Banner Slide" : "Add Banner Slide"}</CardTitle>
                <CardDescription>
                  {editing
                    ? "Change the title or pick new images. An image you don't change stays as it is."
                    : "Upload responsive banner images for the homepage slider."}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddSlider} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="title" className="text-xs font-bold text-gray-600">Slide Title (Optional)</Label>
                    <Input
                      id="title"
                      placeholder="e.g. Trendy Cotton Pairs"
                      value={title}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                      className="text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="subtitle" className="text-xs font-bold text-gray-600">Slide Subtitle (Optional)</Label>
                    <Input
                      id="subtitle"
                      placeholder="e.g. Handcrafted floral prints"
                      value={subtitle}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSubtitle(e.target.value)}
                      className="text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-gray-600 block">
                      {editing ? "Desktop Image" : "Desktop Image (Required)"}
                    </Label>
                    <p className="text-[11px] text-gray-500">
                      Recommended: 2520 × 960 px (21:8, wide). Keep faces and products in the middle; the edges may be cropped.
                    </p>
                    {editing && (
                      <div className="flex items-center gap-2 rounded-md border bg-gray-50 p-2">
                        <img src={editing.imageUrl} alt="Current desktop banner" className="h-12 w-32 rounded object-cover" />
                        <span className="text-[11px] text-gray-500">
                          {desktopFile ? "Will be replaced by the new file" : "Current image (kept unless you pick a new one)"}
                        </span>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => document.getElementById("desktop-file")?.click()}
                        className="text-xs flex items-center gap-2 border-dashed border-2 w-full h-20"
                      >
                        <ImageIcon className="w-4 h-4 text-gray-400" />
                        {desktopFile ? desktopFile.name : editing ? "Change Desktop Banner" : "Select Desktop Banner"}
                      </Button>
                      <input
                        id="desktop-file"
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          setDesktopFile(e.target.files?.[0] || null)
                          e.target.value = ""
                        }}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-bold text-gray-600 block">Mobile Image (Optional)</Label>
                    <p className="text-[11px] text-gray-500">
                      Recommended: 1080 × 1350 px (4:5, portrait). If left empty, the desktop image is used.
                    </p>
                    {editing?.mobileUrl && !mobileFile && (
                      <div className="flex items-center gap-2 rounded-md border bg-gray-50 p-2">
                        <img
                          src={editing.mobileUrl}
                          alt="Current mobile banner"
                          className={`h-16 w-12 rounded object-cover ${removeMobile ? "opacity-30" : ""}`}
                        />
                        <span className="flex-1 text-[11px] text-gray-500">
                          {removeMobile ? "Will be removed; phones will show the desktop image" : "Current mobile image"}
                        </span>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setRemoveMobile((v) => !v)}
                          className="h-7 text-[11px] text-red-600"
                        >
                          {removeMobile ? "Keep it" : "Remove"}
                        </Button>
                      </div>
                    )}
                    <div className="flex items-center gap-3">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => document.getElementById("mobile-file")?.click()}
                        className="text-xs flex items-center gap-2 border-dashed border-2 w-full h-20"
                      >
                        <ImageIcon className="w-4 h-4 text-gray-400" />
                        {mobileFile
                          ? mobileFile.name
                          : editing?.mobileUrl
                            ? "Change Mobile Banner"
                            : editing
                              ? "Add Mobile Banner"
                              : "Select Mobile Banner"}
                      </Button>
                      <input
                        id="mobile-file"
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          setMobileFile(e.target.files?.[0] || null)
                          setRemoveMobile(false)
                          e.target.value = ""
                        }}
                        className="hidden"
                      />
                    </div>
                  </div>

                  {isUploading && (
                    <div className="bg-pink-50 border border-pink-100 p-3 rounded-lg text-center">
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-pink-600 mx-auto" />
                      <p className="text-xs text-pink-600 font-bold mt-2">{uploadProgress}</p>
                    </div>
                  )}

                  {editing ? (
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={resetForm}
                        disabled={isUploading}
                        className="flex-1 flex items-center justify-center gap-2"
                      >
                        <X className="w-4 h-4" />
                        Cancel
                      </Button>
                      <Button
                        type="submit"
                        disabled={isUploading}
                        className="flex-1 bg-pink-600 hover:bg-pink-700 text-white flex items-center justify-center gap-2 font-bold"
                      >
                        <Save className="w-4 h-4" />
                        Save Changes
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="submit"
                      disabled={isUploading || !desktopFile}
                      className="w-full bg-pink-600 hover:bg-pink-700 text-white flex items-center justify-center gap-2 font-bold"
                    >
                      <Plus className="w-4 h-4" />
                      Upload & Add Slide
                    </Button>
                  )}
                  {!editing && !desktopFile && mobileFile && (
                    <p className="text-[11px] text-amber-600 text-center">
                      Pick a desktop image too. To add a mobile image to an existing banner, use Edit on that banner.
                    </p>
                  )}
                </form>
              </CardContent>
            </Card>
          </div>

          {/* Active Slider Banners List */}
          <div className="lg:col-span-8 space-y-4">
            <h2 className="text-lg font-bold text-gray-800">Active Slider Banners ({sliders.length})</h2>
            
            {sliders.length === 0 ? (
              <div className="bg-white border rounded-2xl p-12 text-center text-gray-400">
                <ImageIcon className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p className="font-semibold text-sm">No slider images uploaded.</p>
                <p className="text-xs mt-1">
                  Default backup images are active on the {panel === "reseller" ? "reseller panel" : "customer portal"}.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-6">
                {sliders.map((slider) => (
                  <Card
                    key={slider.id}
                    className={`overflow-hidden flex flex-col justify-between shadow-xs bg-white ${
                      editing?.id === slider.id ? "border-2 border-pink-500 ring-2 ring-pink-200" : "border border-gray-150"
                    }`}
                  >
                    <div>
                      {/* Banner image preview */}
                      <div className="relative aspect-[16/9] w-full bg-gray-50 border-b border-gray-100">
                        <img 
                          src={slider.imageUrl} 
                          alt="Banner Preview" 
                          className="object-cover w-full h-full"
                        />
                        <div className="absolute top-2 left-2 bg-black/60 text-white text-[9px] px-2 py-0.5 rounded font-bold">
                          Desktop
                        </div>
                        {slider.mobileUrl && (
                          <div className="absolute top-2 right-2 bg-pink-600 text-white text-[9px] px-2 py-0.5 rounded font-bold">
                            + Mobile Image
                          </div>
                        )}
                      </div>

                      <div className="p-4 space-y-1">
                        <h3 className="font-bold text-gray-800 text-sm">{slider.title || "No Title"}</h3>
                        <p className="text-xs text-gray-400">{slider.subtitle || "No Subtitle"}</p>
                      </div>
                    </div>

                    <div className="p-4 pt-0 flex justify-end gap-2">
                      {canEdit && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => startEdit(slider)}
                          disabled={isUploading || editing?.id === slider.id}
                          className="flex items-center gap-1 text-xs font-semibold"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          {editing?.id === slider.id ? "Editing..." : "Edit"}
                        </Button>
                      )}
                      <Button
                        variant="destructive"
                        disabled={isUploading}
                        size="sm"
                        onClick={() => handleDeleteSlider(slider)}
                        className="flex items-center gap-1 text-xs font-semibold"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete Banner
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
