"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import PdpButton from "@/assets/buttons/button";
import CmsTimeline from "@/components/timeline/timeline";
import "./create-blog.css";
import { defaultDoc, htmlToDoc } from "@/components/pdp-rich-editor-2";
import {
  createBlogDropdownOption,
  fetchBlogDropdownOptions,
  getCategoryById,
  getClusterById,
  getSubCategoryById,
  uploadCmsAsset,
} from "@/services/cms.service";
import { createBlog, getBlogById, updateBlog } from "@/services/blog.service";
import { useBlogApp } from "@/hooks/useBlogApp";
import { DEPENDENT_DROPDOWNS, DROPDOWN_FIELDS } from "./createBlog.constants";
import {
  estimateReadTime,
  extractFileName,
  getSelectedLabel,
  resolveAuthorName,
  toSlug,
  toIsoWithTimezone,
  formatDisplayDateTime,
  saveScheduledLocalTime,
} from "./createBlog.utils";
import CreateBlogStepOne from "./CreateBlogStepOne";
import CreateBlogStepTwo from "./CreateBlogStepTwo";
import UnsavedChangesModal from "@/components/pdp-rich-editor-2/components/modals/UnsavedChangesModal";
import ScheduleBlogModal from "@/assets/modals/ScheduleBlogModal/ScheduleBlogModal";
import CalendarIcon from "@/assets/Images/icon/calenderICON.svg";

export default function CreateBlog({ blogId = null }) {

  const router = useRouter();
  const { appId } = useBlogApp();
  const normalizedBlogId = blogId ? String(blogId) : null;
  const isEdit = normalizedBlogId !== null;
  
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLoadingBlog, setIsLoadingBlog] = useState(false);
  const [originalBlogMeta, setOriginalBlogMeta] = useState(null);
  const [originalSlug, setOriginalSlug] = useState("");
  const [isDirty, setIsDirty] = useState(false);
  const [showUnsavedModal, setShowUnsavedModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [pendingNavAction, setPendingNavAction] = useState(null);

  const [formData, setFormData] = useState({
    title: "",
    slug: "",
    subtitle: "",
    cover: null,
    coverName: "",
    group: "",
    category: "",
    subcategory: "",
    country: "",
    state: "",
    district: "",
    city: "",
    contentDoc: defaultDoc(),
    content: "",
    blogStatus: "created",
    scheduledAt: null,
    isScheduled: false,
    publishedAt: null,
  });

  const [dropdownState, setDropdownState] = useState({
    group: { loading: false, options: [] },
    category: { loading: false, options: [] },
    subcategory: { loading: false, options: [] },
    country: { loading: false, options: [] },
    state: { loading: false, options: [] },
    district: { loading: false, options: [] },
    city: { loading: false, options: [] },
  });

  const parentParams = useMemo(
    () => ({
      group: formData.group,
      category: formData.category,
      country: formData.country,
      state: formData.state,
      district: formData.district,
    }),
    [formData.category, formData.country, formData.district, formData.group, formData.state]
  );

  const coverInputValue = useMemo(() => {
    return formData.coverName ? { name: formData.coverName } : { name: "" };
  }, [formData.coverName]);

  const setDropdownLoading = (field, loading) => {
    setDropdownState((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        loading,
      },
    }));
  };

  const setDropdownOptions = (field, options) => {
    setDropdownState((prev) => ({
      ...prev,
      [field]: {
        ...prev[field],
        options,
      },
    }));
  };

  const getDropdownLabel = (field, value) => getSelectedLabel(dropdownState, field, value);

  const loadDropdown = async (field, customParams) => {
    setDropdownLoading(field, true);

    try {
      const options = await fetchBlogDropdownOptions(field, {
        ...(customParams || parentParams),
        app_id: appId,
      });
      setDropdownOptions(field, options);
    } catch (error) {
      window.addSnackbar?.(error.message || "Failed to load options", "error");
    } finally {
      setDropdownLoading(field, false);
    }
  };

  const addDropdownOption = async (field, value) => {
    if (!value) {
      return;
    }

    try {
      const createdOption = await createBlogDropdownOption(field, value, {
        ...parentParams,
        app_id: appId,
      });

      setDropdownState((prev) => ({
        ...prev,
        [field]: {
          ...prev[field],
          options: [...prev[field].options, createdOption],
        },
      }));

      handleChange({ target: { name: field, value: createdOption.value } });

      const successLabel =
        typeof value === "string" ? value : value?.name || createdOption.label || "Value";
      window.addSnackbar?.(`${successLabel} added`, "success");
    } catch (error) {
      window.addSnackbar?.(error.message || "Failed to add option", "error");
    }
  };

  const resetDependentDropdowns = (field) => {
    const targets = DEPENDENT_DROPDOWNS[field] || [];

    if (!targets.length) {
      return;
    }

    setDropdownState((prev) => {
      const next = { ...prev };
      targets.forEach((target) => {
        next[target] = {
          ...next[target],
          options: [],
        };
      });
      return next;
    });
  };

  const handleChange = (e) => {
    setIsDirty(true);
    const { name, value } = e.target;

    setFormData((prev) => {
      if (name === "group") {
        resetDependentDropdowns("group");
        return {
          ...prev,
          group: value,
          category: "",
          subcategory: "",
        };
      }

      if (name === "category") {
        resetDependentDropdowns("category");
        return {
          ...prev,
          category: value,
          subcategory: "",
        };
      }

      if (name === "country") {
        resetDependentDropdowns("country");
        return {
          ...prev,
          country: value,
          state: "",
          district: "",
          city: "",
        };
      }

      if (name === "state") {
        resetDependentDropdowns("state");
        return {
          ...prev,
          state: value,
          district: "",
          city: "",
        };
      }

      if (name === "district") {
        resetDependentDropdowns("district");
        return {
          ...prev,
          district: value,
          city: "",
        };
      }

      if (name === "slug") {
        return {
          ...prev,
          slug: value,
        };
      }

      return {
        ...prev,
        [name]: value,
      };
    });
  };

  const handleSlugBlur = (e) => {
    const rawVal = e?.target?.value !== undefined ? e.target.value : formData.slug;

    setFormData((prev) => {
      const val = rawVal !== undefined ? rawVal : prev.slug;
      if (!val || !val.trim()) return prev;
      const formatted = toSlug(val);
      if (formatted === prev.slug) return prev;
      return {
        ...prev,
        slug: formatted,
      };
    });
  };

  const handleCoverUpload = async (e) => {
    const candidate = e?.target?.files?.[0] || e?.target?.value || null;
    const file =
      typeof File !== "undefined" && candidate instanceof File ? candidate : null;

    if (!file) {
      return;
    }

    try {
      window.addSnackbar?.("Uploading cover image...", "info");
      const { url } = await uploadCmsAsset(file, { appId });

      setFormData((prev) => ({
        ...prev,
        cover: url,
        coverName: file.name,
      }));
      setIsDirty(true);

      window.addSnackbar?.("Cover image uploaded successfully", "success");
    } catch (error) {
      console.error("Cover image upload failed:", error);
      window.addSnackbar?.("Cover image upload failed", "error");
    }
  };

  const handleEditorImageUpload = async (file) => {
    try {
      window.addSnackbar?.("Uploading image...", "info");
      const { url } = await uploadCmsAsset(file, { appId });
      window.addSnackbar?.("Image uploaded successfully", "success");
      return {
        src: url,
        url,
        width: 780,
      };
    } catch (err) {
      console.error("Editor image upload failed:", err);
      window.addSnackbar?.(err.message || "Image upload failed", "error");
      throw err;
    }
  };

  // Browser beforeunload (tab close / refresh)
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isDirty]);

  // Intercept all link clicks across the entire layout (e.g. sidebar navigation, top bar, breadcrumbs)
  useEffect(() => {
    const handleGlobalClick = (e) => {
      if (!isDirty) return;

      const anchor = e.target.closest("a[href]");
      if (!anchor) return;

      const targetHref = anchor.getAttribute("href");
      if (!targetHref || targetHref.startsWith("#") || targetHref.startsWith("javascript:")) {
        return;
      }
      if (anchor.target === "_blank") {
        return;
      }

      // Intercept navigation
      e.preventDefault();
      e.stopPropagation();

      setPendingNavAction(() => () => {
        router.push(targetHref);
      });
      setShowUnsavedModal(true);
    };

    // Capture phase intercepts before Next.js Link handler
    document.addEventListener("click", handleGlobalClick, true);
    return () => {
      document.removeEventListener("click", handleGlobalClick, true);
    };
  }, [isDirty, router]);

  // Intercept browser back / forward navigation
  useEffect(() => {
    if (!isDirty) return;

    window.history.pushState({ isNavGuard: true }, "", window.location.href);

    const handlePopState = () => {
      if (isDirty) {
        window.history.pushState({ isNavGuard: true }, "", window.location.href);
        setPendingNavAction(() => () => {
          setIsDirty(false);
          window.history.back();
        });
        setShowUnsavedModal(true);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [isDirty]);

  const handleSafeNavigation = (action) => {
    if (isDirty) {
      setPendingNavAction(() => action);
      setShowUnsavedModal(true);
    } else {
      action();
    }
  };

  const handleBack = () => {
    handleSafeNavigation(() => router.push("/blog/blogs"));
  };

  const handleStepChange = (targetStep) => {
    handleSafeNavigation(() => setStep(targetStep));
  };

  const handleModalSaveDraft = async () => {
    const success = await submitBlog("draft", false);
    if (success !== false) {
      setIsDirty(false);
      setShowUnsavedModal(false);
      if (pendingNavAction) {
        const action = pendingNavAction;
        setPendingNavAction(null);
        action();
      }
    }
  };

  const handleModalLeaveWithoutSaving = () => {
    setIsDirty(false);
    setShowUnsavedModal(false);
    if (pendingNavAction) {
      const action = pendingNavAction;
      setPendingNavAction(null);
      action();
    }
  };

  const handleModalCancel = () => {
    setShowUnsavedModal(false);
    setPendingNavAction(null);
  };

  const getSavedSlugFromResponse = (response) =>
    response?.slug ||
    response?.data?.slug ||
    response?.data?.data?.slug ||
    response?.blog?.slug ||
    response?.data?.blog?.slug ||
    response?.result?.slug ||
    response?.data?.result?.slug ||
    "";

  const isAcceptedSavedSlug = (savedSlug, requestedSlug) => {
    const saved = toSlug(savedSlug || "");
    const requested = toSlug(requestedSlug || "");

    return saved === requested || new RegExp(`^${requested.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d+$`).test(saved);
  };

  const buildBlogPayload = (statusOverride, scheduledAtOverride) => {
    const currentUserName = resolveAuthorName();
    const originalAuthorName =
      originalBlogMeta?.authorName ||
      originalBlogMeta?.createdBy ||
      currentUserName;

    const scheduledIso = toIsoWithTimezone(scheduledAtOverride ?? formData.scheduledAt);
    const scheduledTime = scheduledIso ? new Date(scheduledIso).getTime() : NaN;
    const isFutureSchedule =
      Boolean(formData.isScheduled && scheduledIso) &&
      !Number.isNaN(scheduledTime) &&
      scheduledTime > Date.now();

    const determinedStatus =
      statusOverride === "draft"
        ? "draft"
        : statusOverride === "published"
        ? "published"
        : statusOverride === "scheduled"
        ? "scheduled"
        : isEdit
        ? formData.blogStatus || "created"
        : isFutureSchedule
        ? "scheduled"
        : "published";
    const slugValue = toSlug(formData.slug?.trim() ? formData.slug : formData.title);

    const payload = {
      app_id: appId,
      user_id: null,
      cluster_id: formData.group ? Number(formData.group) : null,
      category_id: formData.category ? Number(formData.category) : null,
      sub_category_id: formData.subcategory ? Number(formData.subcategory) : null,
      blog_title: formData.title?.trim(),
      description: formData.content || "",
      time_to_read: estimateReadTime(formData.content || formData.subtitle),
      blog_status: determinedStatus,
      carousel_status: 1,
      view_count: 0,
      img_1: formData.cover || "",
      img_2: "",
      obj_1: formData.subtitle || "",
      obj_2: getDropdownLabel("country", formData.country),
      obj_3: getDropdownLabel("state", formData.state),
      obj_4: getDropdownLabel("district", formData.district),
      obj_5: getDropdownLabel("city", formData.city),
      status: 1,
    };

    if (determinedStatus === "scheduled" && scheduledIso) {
      payload.scheduled_at = scheduledIso;
    }

    if (formData.publishedAt) {
      payload.published_at = formData.publishedAt;
    }

    if (isEdit) {
      payload.author_name = originalAuthorName;
      payload.created_by = originalBlogMeta?.createdBy || originalAuthorName;
      payload.updated_by = currentUserName;
    } else {
      payload.slug = slugValue;
      payload.author_name = currentUserName;
      payload.created_by = currentUserName;
    }

    return payload;
  };

  const submitBlog = async (
    statusOverride,
    navigateOnSuccess = true,
    scheduledAtOverride,
    scheduledLocalDisplayOverride
  ) => {
    if (!formData.title?.trim()) {
      window.addSnackbar?.("Blog title is required", "error");
      return false;
    }

    setIsSubmitting(true);

    try {
      const payload = buildBlogPayload(statusOverride, scheduledAtOverride);

      let response;
      let savedSlug = "";

      if (isEdit) {
        const requestedSlug = toSlug(formData.slug || "");
        const originalComparableSlug = toSlug(originalSlug || "");
        const shouldUpdateSlug = requestedSlug !== originalComparableSlug;

        response = await updateBlog(normalizedBlogId, payload);

        if (shouldUpdateSlug) {
          if (!requestedSlug) {
            throw new Error("Blog slug is required");
          }

          const slugResponse = await updateBlog(normalizedBlogId, {
            slug: requestedSlug,
          });
          savedSlug = getSavedSlugFromResponse(slugResponse) || requestedSlug;
        }

        const refreshedBlog = await getBlogById(normalizedBlogId);

        if (!refreshedBlog) {
          throw new Error("Blog update could not be verified. Please refresh and try again.");
        }

        savedSlug = refreshedBlog?.slug || "";

        if (!isAcceptedSavedSlug(savedSlug, requestedSlug)) {
          throw new Error(
            `Slug update was not saved. Requested "${requestedSlug}", but saved slug is "${savedSlug || originalSlug}".`
          );
        }
      } else {
        response = await createBlog(payload);
        savedSlug = getSavedSlugFromResponse(response) || payload.slug;
      }

      if (payload.blog_status === "scheduled" && scheduledLocalDisplayOverride) {
        const savedBlogId =
          normalizedBlogId ||
          response?.id ||
          response?.data?.id ||
          response?.data?.data?.id ||
          response?.blog?.id ||
          response?.data?.blog?.id;
        saveScheduledLocalTime(savedBlogId, scheduledLocalDisplayOverride);
      }

      setIsDirty(false);
      setOriginalSlug(savedSlug || "");

      setFormData((prev) => ({
        ...prev,
        blogStatus: payload.blog_status,
        slug: savedSlug || prev.slug,
      }));

      window.addSnackbar?.(
        isEdit ? "Blog updated successfully" : "Blog created successfully",
        "success"
      );

      if (navigateOnSuccess) {
        router.refresh();
        router.push("/blog/blogs");
      }
      return true;
    } catch (error) {
      console.error("Blog save failed:", error);
      window.addSnackbar?.(error.message || "Failed to save blog", "error");
      return false;
    } finally {
      setIsSubmitting(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    async function loadEditBlog() {
      if (!isEdit || !normalizedBlogId) {
        return;
      }

      setIsLoadingBlog(true);

      try {
        const blog = await getBlogById(normalizedBlogId);

        if (!blog || !mounted) {
          return;
        }

        const groupId = blog.cluster_id ? String(blog.cluster_id) : "";
        const categoryId = blog.category_id ? String(blog.category_id) : "";
        const subCategoryId = blog.sub_category_id ? String(blog.sub_category_id) : "";
        const originalAuthorName =
          blog.author_name ||
          blog.authorName ||
          blog.created_by_name ||
          blog.createdByName ||
          blog.created_by ||
          blog.createdBy ||
          blog.author ||
          "";

        setOriginalBlogMeta({
          authorName: originalAuthorName,
          createdBy: blog.created_by || blog.createdBy || originalAuthorName,
        });

        const savedLocation = {
          country: blog.obj_2 ? String(blog.obj_2) : "",
          state: blog.obj_3 ? String(blog.obj_3) : "",
          district: blog.obj_4 ? String(blog.obj_4) : "",
          city: blog.obj_5 ? String(blog.obj_5) : "",
        };

        const resolveSelectedValue = (savedValue, options = []) => {
          if (!savedValue) {
            return "";
          }

          const exactByValue = options.find(
            (option) => String(option.value) === String(savedValue)
          );
          if (exactByValue) {
            return String(exactByValue.value);
          }

          const exactByLabel = options.find(
            (option) =>
              String(option.label || "").trim().toLowerCase() ===
              String(savedValue).trim().toLowerCase()
          );
          if (exactByLabel) {
            return String(exactByLabel.value);
          }

          return String(savedValue);
        };

        const countryOptions = await fetchBlogDropdownOptions(DROPDOWN_FIELDS.country, {
          app_id: appId,
        });
        const resolvedCountryValue = resolveSelectedValue(savedLocation.country, countryOptions);

        const stateOptions = resolvedCountryValue
          ? await fetchBlogDropdownOptions(DROPDOWN_FIELDS.state, {
              country: resolvedCountryValue,
              app_id: appId,
            })
          : [];
        const resolvedStateValue = resolveSelectedValue(savedLocation.state, stateOptions);

        const districtOptions = resolvedStateValue
          ? await fetchBlogDropdownOptions(DROPDOWN_FIELDS.district, {
              country: resolvedCountryValue,
              state: resolvedStateValue,
              app_id: appId,
            })
          : [];
        const resolvedDistrictValue = resolveSelectedValue(savedLocation.district, districtOptions);

        const cityOptions = resolvedDistrictValue
          ? await fetchBlogDropdownOptions(DROPDOWN_FIELDS.city, {
              country: resolvedCountryValue,
              state: resolvedStateValue,
              district: resolvedDistrictValue,
              app_id: appId,
            })
          : [];
        const resolvedCityValue = resolveSelectedValue(savedLocation.city, cityOptions);

        const scheduledAt = blog.scheduled_at || blog.scheduledAt || null;
        const publishedAt = blog.published_at || blog.publishedAt || null;

        const loadedSlug = blog.slug || "";

        setFormData((prev) => ({
          ...prev,
          title: blog.blog_title || "",
          slug: loadedSlug,
          subtitle: blog.obj_1 || "",
          cover: blog.img_1 || null,
          coverName: extractFileName(blog.img_1),
          group: groupId,
          category: categoryId,
          subcategory: subCategoryId,
          country: resolvedCountryValue,
          state: resolvedStateValue,
          district: resolvedDistrictValue,
          city: resolvedCityValue,
          content: blog.description || "",
          contentDoc: blog.description ? htmlToDoc(blog.description) : defaultDoc(),
          blogStatus: blog.blog_status || "created",
          scheduledAt: scheduledAt,
          isScheduled: Boolean(scheduledAt),
          publishedAt: publishedAt,
        }));
        setOriginalSlug(loadedSlug);
        setIsDirty(false);

        const [cluster, category, subCategory] = await Promise.all([
          groupId ? getClusterById(groupId) : null,
          categoryId ? getCategoryById(categoryId) : null,
          subCategoryId ? getSubCategoryById(subCategoryId) : null,
        ]);

        if (!mounted) {
          return;
        }

        setDropdownState((prev) => ({
          ...prev,
          group: {
            ...prev.group,
            options: cluster ? [{ value: String(cluster.id), label: cluster.name }] : prev.group.options,
          },
          category: {
            ...prev.category,
            options: category ? [{ value: String(category.id), label: category.name }] : prev.category.options,
          },
          subcategory: {
            ...prev.subcategory,
            options: subCategory
              ? [{ value: String(subCategory.id), label: subCategory.name }]
              : prev.subcategory.options,
          },
          country: {
            ...prev.country,
            options: countryOptions,
          },
          state: {
            ...prev.state,
            options: stateOptions,
          },
          district: {
            ...prev.district,
            options: districtOptions,
          },
          city: {
            ...prev.city,
            options: cityOptions,
          },
        }));
      } catch (error) {
        console.error("Failed to load blog:", error);
        window.addSnackbar?.(error.message || "Failed to load blog", "error");
      } finally {
        if (mounted) {
          setIsLoadingBlog(false);
        }
      }
    }

    loadEditBlog();

    return () => {
      mounted = false;
    };
  }, [appId, isEdit, normalizedBlogId]);

  return (
    <div className="create-blog-wrapper">

      {/* TOP HEADER */}

      <div className="create-blog-top">

        <div className="left-section">
          {step === 2 && (
            <button 
              className="back-button"
              onClick={() => handleStepChange(1)}
            >
              ← {isEdit ? "Edit Blog" : "Create Blog"}
            </button>
          )}
          {step === 1 && (
            <button 
              className="back-button"
              onClick={handleBack}
            >
              ← Back
            </button>
          )}
        </div>

        <CmsTimeline currentStep={step} />

        <div className="right-section">

          {step === 2 && (
            <PdpButton variant="outline" size="sm" onClick={() => handleStepChange(1)}>
              ← Back
            </PdpButton>
          )}

          <PdpButton
            variant="outline"
            size="sm"
            onClick={() => submitBlog("draft", false)}
            disabled={isSubmitting || isLoadingBlog}
          >
            Save as draft
          </PdpButton>

          {step === 2 && (
            <PdpButton
              variant="outline"
              size="sm"
              icon={CalendarIcon}
              iconPosition="left"
              onClick={() => setShowScheduleModal(true)}
              disabled={isSubmitting || isLoadingBlog}
              title={
                formData.scheduledAt
                  ? `Scheduled for ${formatDisplayDateTime(formData.scheduledAt)}`
                  : "Schedule publishing date and time"
              }
            >
              Schedule
            </PdpButton>
          )}

          {step === 1 && (
            <PdpButton variant="primary" size="sm" onClick={() => setStep(2)}>
              Next →
            </PdpButton>
          )}

          {step === 2 && (
            <PdpButton 
              variant="primary" 
              size="sm"
              onClick={() => submitBlog(isEdit ? undefined : "published", true)}
              disabled={isSubmitting || isLoadingBlog}
            >
              {isSubmitting ? "Saving..." : isEdit ? "Update" : "Publish"}
            </PdpButton>
          )}

        </div>
      </div>

      {/* STEP 1 */}

      {step === 1 && (
        <CreateBlogStepOne
          formData={formData}
          coverInputValue={coverInputValue}
          dropdownState={dropdownState}
          getSelectedLabel={getDropdownLabel}
          handleChange={handleChange}
          handleSlugBlur={handleSlugBlur}
          handleCoverUpload={handleCoverUpload}
          loadDropdown={loadDropdown}
          addDropdownOption={addDropdownOption}
        />
      )}


      {/* STEP 2 */}

      {step === 2 && (
        <CreateBlogStepTwo
          contentDoc={formData.contentDoc}
          onDocChange={(doc) => {
            setIsDirty(true);
            setFormData((prev) => ({
              ...prev,
              contentDoc: doc,
            }));
          }}
          onHtmlChange={(html) => {
            setIsDirty(true);
            setFormData((prev) => ({
              ...prev,
              content: html,
            }));
          }}
          onDirtyChange={(dirty) => {
            if (dirty) setIsDirty(true);
          }}
          onUploadImage={handleEditorImageUpload}
        />
      )}

      {/* UNSAVED CHANGES MODAL */}
      <UnsavedChangesModal
        open={showUnsavedModal}
        isSaving={isSubmitting}
        onSaveDraft={handleModalSaveDraft}
        onLeaveWithoutSaving={handleModalLeaveWithoutSaving}
        onCancel={handleModalCancel}
      />

      {/* SCHEDULE MODAL */}
      <ScheduleBlogModal
        isOpen={showScheduleModal}
        blog={{
          title: formData.title || (isEdit ? "Edit Blog" : "Create Blog"),
          scheduledAt: formData.scheduledAt,
        }}
        onClose={() => setShowScheduleModal(false)}
        onSaveSchedule={async (isoString, localDisplayTime) => {
          setFormData((prev) => ({
            ...prev,
            scheduledAt: isoString,
            isScheduled: true,
          }));
          setShowScheduleModal(false);
          await submitBlog("scheduled", true, isoString, localDisplayTime);
        }}
        onPublishImmediately={
          formData.scheduledAt
            ? () => {
                setFormData((prev) => ({
                  ...prev,
                  scheduledAt: null,
                  isScheduled: false,
                }));
                setIsDirty(true);
                setShowScheduleModal(false);
                window.addSnackbar?.(
                  "Schedule removed. Blog will be published immediately upon submission.",
                  "info"
                );
              }
            : undefined
        }
      />

    </div>
  );
}
