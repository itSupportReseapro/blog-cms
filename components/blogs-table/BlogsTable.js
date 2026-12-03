"use client";

import "./blogsTable.css";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useMemo, useEffect } from "react";

import PdpButton from "@/assets/buttons/button";
import { UniversalTable } from "@/components/universal-table";
import { useBlog } from "@/hooks/useBlog";
import { useBlogApp } from "@/hooks/useBlogApp";
import { useAuth } from "@/hooks/useAuth";
import { resolveAuthorName } from "@/components/create-blog/createBlog.utils";
import { getBlogById, updateBlog } from "@/services/blog.service";
import {
  getClusterById,
  getCategoryById,
  getSubCategoryById,
  fetchBlogDropdownOptions,
} from "@/services/cms.service";

import DeleteBlogModal from "@/assets/modals/DeleteBlogModal/DeleteBlogModal";
import BlogDetailsModal from "@/assets/modals/BlogDetailsModal/BlogDetailsModal";
import ScheduleBlogModal from "@/assets/modals/ScheduleBlogModal/ScheduleBlogModal";
import {
  formatDisplayDateTime,
  getScheduledLocalTime,
  saveScheduledLocalTime,
} from "@/components/create-blog/createBlog.utils";

import PlusIcon from "@/assets/Images/icon/plus-icon.svg";

/* ================= ACTION MENU LOGIC ================= */

const tableActions = [
  {
    key: "publish",
    label: "Publish",
    condition: (row) =>
      row.status === "created" ||
      row.status === "draft" ||
      row.status === "unpublished"
  },
  {
    key: "publish_immediately",
    label: "Publish Immediately",
    condition: (row) => row.status === "scheduled",
  },
  {
    key: "schedule",
    label: "Schedule",
    condition: (row) => row.activeStatus === 1 && row.status !== "deleted",
  },
  {
    key: "unpublish",
    label: "Unpublish",
    condition: (row) => row.status === "published"
  },
  {
    key: "draft",
    label: "Move to Draft",
    condition: (row) =>
      row.status === "published" ||
      row.status === "unpublished" ||
      row.status === "created"
  },
  {
    key: "edit",
    label: "Edit",
    condition: (row) =>
      row.status === "published" ||
      row.status === "unpublished" ||
      row.status === "draft" ||
      row.status === "created"
  },
  {
    key: "details",
    label: "Details",
    condition: () => true
  },
  {
    key: "delete",
    label: "Delete",
    condition: (row) =>
      row.activeStatus === 1 &&
      ["published", "scheduled", "unpublished", "draft", "created"].includes(row.status)
  },
  {
    key: "rollback",
    label: "Roll Back",
    condition: (row) => row.status === "deleted"
  }
];

/* ================= DATA ================= */

const statuses = [
  "published",
  "scheduled",
  "draft",
  "created",
  "unpublished",
  "deleted"
];

const actionStatusMap = {
  publish: {
    nextStatus: "published",
    successMessage: "Blog published",
  },
  unpublish: {
    nextStatus: "unpublished",
    successMessage: "Blog unpublished",
  },
  draft: {
    nextStatus: "draft",
    successMessage: "Blog moved to draft",
  },
  delete: {
    nextStatus: "deleted",
    successMessage: "Blog deleted",
  },
  rollback: {
    nextStatus: "created",
    successMessage: "Blog rolled back to created",
  },
};

function pickFirstValue(...values) {
  return values.find((value) => value !== undefined && value !== null && value !== "") || "";
}

function normalizeBlogRow(item, index = 0, fallbackAuthor = "") {
  const rawStatus = String(item?.blog_status || "").trim().toLowerCase();

  const createdDate = pickFirstValue(
    item?.created_at,
    item?.createdAt,
    item?.created_date,
    item?.createdDate,
    item?.create_date,
    item?.createDate,
    item?.created_on,
    item?.createdOn,
    item?.blog_created_date,
    item?.blogCreatedDate
  );

  const updatedDate = pickFirstValue(
    item?.lastUpdated,
    item?.updated_at,
    item?.updatedAt,
    item?.updated_date,
    item?.updatedDate,
    item?.last_updated,
    item?.last_updated_at,
    item?.modified_at,
    item?.modifiedAt
  );

  const publishedDate = pickFirstValue(
    item?.published_at,
    item?.publishedAt,
    item?.published_date,
    item?.publishedDate
  );

  const scheduledDate = pickFirstValue(
    item?.scheduled_at,
    item?.scheduledAt
  );

  const savedLocalSchedule = getScheduledLocalTime(item?.id || item?.blog_id);
  const localScheduledDate = rawStatus === "scheduled"
    ? savedLocalSchedule || scheduledDate
    : scheduledDate;
  const scheduledDisplayDate = rawStatus === "scheduled"
    ? savedLocalSchedule || scheduledDate
    : rawStatus === "published"
    ? savedLocalSchedule
    : "";

  const finalStatus = statuses.includes(rawStatus) ? rawStatus : (rawStatus || "created");

  const authorCandidates = [
    item?.author_name,
    item?.authorName,
    item?.created_by_name,
    item?.createdByName,
    item?.created_by,
    item?.createdBy,
    item?.author,
    item?.user?.name,
    item?.user?.username,
    item?.user?.email,
    item?.user_name,
    item?.userName,
  ];

  const validAuthor = authorCandidates.find(
    (name) => typeof name === "string" && name.trim() && !name.toLowerCase().includes("unknown")
  );

  const updatedByCandidates = [
    item?.updated_name,
    item?.updatedName,
    item?.updated_by_name,
    item?.updatedByName,
    item?.updated_by,
    item?.updatedBy,
    item?.modified_by,
    item?.modifiedBy,
  ];

  const validUpdatedBy = updatedByCandidates.find(
    (name) => typeof name === "string" && name.trim() && !name.toLowerCase().includes("unknown")
  );

  return {
    id: item?.id || item?.blog_id || index + 1,
    title: item?.title || item?.blog_title || item?.name || "Untitled Blog",
    subtitle: item?.subtitle || item?.obj_1 || "",
    description: item?.description || "",
    author: validAuthor || fallbackAuthor || "Unknown author",
    createdAt: createdDate,
    lastUpdated: updatedDate || createdDate,
    publishedAt: publishedDate,
    scheduledAt: localScheduledDate,
    scheduledDisplayAt: scheduledDisplayDate || scheduledDate,
    updatedName: validUpdatedBy || "-",
    deletedAt: item?.deleted_at || item?.deletedAt || "",
    slug: item?.slug || "",
    timeToRead: item?.time_to_read ?? item?.timeToRead ?? null,
    viewCount: item?.view_count ?? item?.viewCount ?? 0,
    carouselStatus: item?.carousel_status ?? item?.carouselStatus ?? null,
    activeStatus: Number(item?.status),
    appId: item?.app_id ?? item?.appId ?? null,
    status: finalStatus,
  };
}

/* ================= COMPONENT ================= */

export default function BlogsTable() {

  const router = useRouter();
  const { appId } = useBlogApp();
  const { user } = useAuth();
  const currentUserName = useMemo(() => {
    const fromUtils = resolveAuthorName();
    if (fromUtils && !fromUtils.toLowerCase().includes("unknown")) return fromUtils;
    if (user?.name && !user.name.toLowerCase().includes("unknown")) return user.name;
    if (user?.first_name || user?.last_name) return `${user.first_name || ""} ${user.last_name || ""}`.trim();
    if (user?.email) return user.email.split("@")[0];
    return "";
  }, [user]);
  const [activeStatus, setActiveStatus] = useState("all");
  const { posts, loading, refetch } = useBlog({
    status: "all",
    page: 1,
    limit: 200,
    appId,
  });
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [isActionLoading, setIsActionLoading] = useState(false);
  const [selectedBlog, setSelectedBlog] = useState(null);
  const [detailsBlog, setDetailsBlog] = useState(null);

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [scheduleBlog, setScheduleBlog] = useState(null);

  useEffect(() => {
    const interval = setInterval(() => {
      refetch();
    }, 30000);
    return () => clearInterval(interval);
  }, [refetch]);

  const applyStatusUpdate = async (row, actionKey) => {
    const actionConfig = actionStatusMap[actionKey];

    if (!row?.id || !actionConfig) {
      return;
    }

    setIsActionLoading(true);

    try {
      await updateBlog(row.id, {
        blog_status: actionConfig.nextStatus,
      });

      await refetch();
      window.addSnackbar?.(actionConfig.successMessage, "success");
    } catch (error) {
      window.addSnackbar?.(error.message || "Failed to update blog status", "error");
    } finally {
      setIsActionLoading(false);
    }
  };

  const normalizedBlogRows = useMemo(() => {
    const sourceRows = Array.isArray(posts) ? posts : [];

    return sourceRows.map((item, index) => normalizeBlogRow(item, index, currentUserName));
  }, [posts, currentUserName]);

  const statusOptions = useMemo(
    () => [
      { key: "all", label: "All Blogs" },
      { key: "scheduled", label: "Scheduled" },
      { key: "draft", label: "Draft" },
      { key: "created", label: "Created" },
      { key: "published", label: "Published" },
      { key: "unpublished", label: "Unpublished" },
      { key: "deleted", label: "Deleted" },
    ],
    []
  );

  const handleTableAction = async (actionKey, row) => {

    if (actionKey === "delete") {
      setSelectedBlog(row);
      setDeleteModalOpen(true);
      return;
    }

    if (actionKey === "schedule") {
      setScheduleBlog(row);
      setScheduleModalOpen(true);
      return;
    }

    if (actionKey === "publish_immediately") {
      setIsActionLoading(true);
      try {
        await updateBlog(row.id, {
          blog_status: "published",
          status: 1,
        });
        await refetch();
        window.addSnackbar?.("Blog published immediately", "success");
      } catch (error) {
        window.addSnackbar?.(error.message || "Failed to publish immediately", "error");
      } finally {
        setIsActionLoading(false);
      }
      return;
    }

    if (actionKey === "details") {
      setIsActionLoading(true);

      try {
        const raw = await getBlogById(row.id);
        const b = raw || {};

        const groupId    = b.cluster_id      ? String(b.cluster_id)      : null;
        const catId      = b.category_id     ? String(b.category_id)     : null;
        const subCatId   = b.sub_category_id ? String(b.sub_category_id) : null;
        const countryId  = b.obj_2 ? String(b.obj_2) : null;
        const stateId    = b.obj_3 ? String(b.obj_3) : null;
        const districtId = b.obj_4 ? String(b.obj_4) : null;
        const cityId     = b.obj_5 ? String(b.obj_5) : null;

        const [cluster, category, subCategory, countryOptions] = await Promise.all([
          groupId   ? getClusterById(groupId).catch(() => null)                   : null,
          catId     ? getCategoryById(catId).catch(() => null)                    : null,
          subCatId  ? getSubCategoryById(subCatId).catch(() => null)              : null,
          countryId ? fetchBlogDropdownOptions("country", { app_id: appId }).catch(() => []) : Promise.resolve([]),
        ]);

        const countryLabel = countryId
          ? countryOptions.find((o) => String(o.value) === countryId)?.label || countryId
          : null;

        let stateLabel    = stateId    || null;
        let districtLabel = districtId || null;
        let cityLabel     = cityId     || null;

        if (countryId && stateId) {
          const stateOptions = await fetchBlogDropdownOptions("state", { country: countryId, app_id: appId }).catch(() => []);
          stateLabel = stateOptions.find((o) => String(o.value) === stateId)?.label || stateId;

          if (districtId) {
            const districtOptions = await fetchBlogDropdownOptions("district", { country: countryId, state: stateId, app_id: appId }).catch(() => []);
            districtLabel = districtOptions.find((o) => String(o.value) === districtId)?.label || districtId;

            if (cityId) {
              const cityOptions = await fetchBlogDropdownOptions("city", { country: countryId, state: stateId, district: districtId, app_id: appId }).catch(() => []);
              cityLabel = cityOptions.find((o) => String(o.value) === cityId)?.label || cityId;
            }
          }
        }

        setDetailsBlog({
          title:       b.blog_title || b.title || row.title,
          coverImage:  b.img_1 || null,
          subtitle:    b.obj_1 || "",
          author:
            b.author_name ||
            b.authorName ||
            b.created_by_name ||
            b.createdByName ||
            b.created_by ||
            b.createdBy ||
            b.author ||
            row.author,
          lastUpdated:
            b.lastUpdated ||
            b.updated_at ||
            b.updatedAt ||
            b.updated_date ||
            b.updatedDate ||
            b.last_updated ||
            b.last_updated_at ||
            b.modified_at ||
            b.modifiedAt ||
            row.lastUpdated,
          status: b.blog_status || row.status,
          publishedAt: b.published_at || b.publishedAt || row.publishedAt,
          scheduledAt: b.scheduled_at || b.scheduledAt || row.scheduledAt,
          slug: b.slug || row.slug || "",
          group:       cluster?.name      || null,
          category:    category?.name     || null,
          subcategory: subCategory?.name  || null,
          country:     countryLabel,
          state:       stateLabel,
          district:    districtLabel,
          city:        cityLabel,
          description: b.description || "",
        });
        setDetailsModalOpen(true);
      } catch (error) {
        window.addSnackbar?.(error.message || "Failed to fetch blog details", "error");
      } finally {
        setIsActionLoading(false);
      }

      return;
    }

    if (actionKey === "edit") {
      router.push(`/blog/blogs/${row.id}/edit`);
      return;
    }

    if (actionStatusMap[actionKey]) {
      await applyStatusUpdate(row, actionKey);
      return;
    }

    console.log(`Action: ${actionKey}`, row);
  };

  const filteredData = useMemo(() => {

    let data = normalizedBlogRows;

    if (activeStatus !== "all") {
      data = data.filter((item) => item.status === activeStatus);
    }

    return data;

  }, [activeStatus, normalizedBlogRows]);

  const blogPostsColumns = [
    {
      field: "title",
      label: "Blog Title",
      width: 185,
      minWidth: 120,
      sortable: true
    },

    {
      field: "author",
      label: "Author",
      width: 125,
      minWidth: 90,
      sortable: true
    },

    {
      field: "viewCount",
      label: "View",
      width: 90,
      minWidth: 75,
      sortable: true,
      render: (value) => Number(value || 0).toLocaleString("en-IN")
    },

    {
      field: "publishedAt",
      label: "Published / Scheduled At",
      type: "date",
      width: 170,
      minWidth: 135,
      sortable: true,
      render: (value, row) => {
        if (row.status === "scheduled" && row.scheduledDisplayAt) {
          return (
            <span
              style={{
                fontSize: "12px",
                color: "#0369a1",
                background: "#e0f2fe",
                padding: "2px 8px",
                borderRadius: "6px",
                whiteSpace: "nowrap",
                cursor: "pointer",
              }}
              title={`Scheduled for ${formatDisplayDateTime(row.scheduledDisplayAt)}`}
              onClick={() => {
                setScheduleBlog(row);
                setScheduleModalOpen(true);
              }}
            >
              ⏳ {formatDisplayDateTime(row.scheduledDisplayAt)}
            </span>
          );
        }
        const displayDate = row.scheduledDisplayAt || value || row.publishedAt || row.scheduledAt;
        return displayDate ? formatDisplayDateTime(displayDate) : "-";
      }
    },

    {
      field: "createdAt",
      label: "Created Date",
      type: "date",
      width: 115,
      minWidth: 95,
      sortable: true
    },

    {
      field: "lastUpdated",
      label: "Last Updated",
      type: "date",
      width: 115,
      minWidth: 95,
      sortable: true
    },

    {
      field: "updatedName",
      label: "Updated Name",
      width: 120,
      minWidth: 95,
      sortable: true
    },

    {
      field: "status",
      label: "Status",
      width: 105,
      minWidth: 90,
      sortable: true,
      render: (value, row) => {
        const displayStatus = row.status || value || "created";
        return (
          <span className={`status-pill ${displayStatus}`}>
            {displayStatus}
          </span>
        );
      }
    }
  ];

  const tableActionsForRows = tableActions.map((action) => ({
    ...action,
    onClick: (row) => handleTableAction(action.key, row),
  }));

  const toolbarLeft = (
    <div className="blogs-toolbarLeft">
      <Link href="/blog/blogs/create" className="blogs-createLink">
        <PdpButton
          variant="primary"
          size="md"
          radius="sm"
          icon={PlusIcon}
          iconPosition="left"
          className="blogs-createBtn"
        >
          Create Blog
        </PdpButton>
      </Link>

      <label className="blogs-statusFilter">
        <span className="blogs-statusFilterLabel">Status</span>
        <select
          value={activeStatus}
          onChange={(event) => setActiveStatus(event.target.value)}
          aria-label="Filter blogs by status"
        >
          {statusOptions.map((option) => (
            <option key={option.key} value={option.key}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );

  return (
    <section className="blogs-table-wrapper">

      <div className="main-card">

        <div className="table-wrapper">

          <UniversalTable
            variant="data"
            rows={filteredData}
            columns={blogPostsColumns}
            // title="Blogs"
            toolbarLeft={toolbarLeft}
            searchPlaceholder="Search blogs by title or author"
            actions={tableActionsForRows}
            rowKey="id"
            defaultPageSize={20}
            pageSizeOptions={[20, 30, 50]}
            breakpoint={768}
            enableFilters={true}
            showFilterButton={true}
            showActions={true}
            showFooter={true}
            exportFileBaseName="blogs"
            bodyHeight={520}
            loading={loading || isActionLoading}
            autoFitColumns={false}
          />

        </div>

      </div>

      {/* ================= DELETE MODAL ================= */}

      <DeleteBlogModal
        isOpen={deleteModalOpen}
        blogTitle={selectedBlog?.title}
        onClose={() => setDeleteModalOpen(false)}
        onConfirm={async () => {
          await applyStatusUpdate(selectedBlog, "delete");
          setDeleteModalOpen(false);
          setSelectedBlog(null);
        }}
      />

      {/* ================= DETAILS MODAL ================= */}

      <BlogDetailsModal
        isOpen={detailsModalOpen}
        blog={detailsBlog}
        onClose={() => { setDetailsModalOpen(false); setDetailsBlog(null); }}
      />

      {/* ================= SCHEDULE MODAL ================= */}

      <ScheduleBlogModal
        isOpen={scheduleModalOpen}
        blog={scheduleBlog}
        isLoading={isActionLoading}
        onClose={() => { setScheduleModalOpen(false); setScheduleBlog(null); }}
        onSaveSchedule={async (isoString, localDisplayTime) => {
          setIsActionLoading(true);
          try {
            await updateBlog(scheduleBlog.id, {
              blog_status: "scheduled",
              scheduled_at: isoString,
              status: 1,
            });
            saveScheduledLocalTime(scheduleBlog.id, localDisplayTime);
            await refetch();
            setScheduleModalOpen(false);
            setScheduleBlog(null);
            window.addSnackbar?.("Publishing schedule updated", "success");
          } catch (error) {
            window.addSnackbar?.(error.message || "Failed to update schedule", "error");
          } finally {
            setIsActionLoading(false);
          }
        }}
        onPublishImmediately={scheduleBlog?.status === "scheduled" ? async () => {
          setIsActionLoading(true);
          try {
            await updateBlog(scheduleBlog.id, {
              blog_status: "published",
              status: 1,
            });
            await refetch();
            setScheduleModalOpen(false);
            setScheduleBlog(null);
            window.addSnackbar?.("Blog published immediately", "success");
          } catch (error) {
            window.addSnackbar?.(error.message || "Failed to publish immediately", "error");
          } finally {
            setIsActionLoading(false);
          }
        } : null}
      />

    </section>
  );
}
