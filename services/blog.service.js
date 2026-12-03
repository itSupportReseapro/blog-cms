import apiClient from "@/lib/axios";
import { getCurrentBlogAppId } from "@/lib/blogAppContext";
import { getCmsBaseUrl } from "@/services/cms/config";

const REVIEW_APP_ID = 6;

async function getBlogViewCount(blogId) {
  const params = new URLSearchParams({
    app_id: String(REVIEW_APP_ID),
    entity_type: "blog",
    entity_id: String(blogId),
  });
  const response = await fetch(`/api/entity-views?${params}`, {
    credentials: "include",
  });
  const responseText = await response.text();
  let result;
  try {
    result = responseText ? JSON.parse(responseText) : null;
  } catch {
    result = null;
  }
  if (!response.ok) {
    const detail = result?.message || result?.error || responseText || response.statusText;
    throw new Error(`View count request failed (${response.status}): ${detail}`);
  }
  const count = Number(result?.data?.view_count);
  if (!result?.success || !Number.isFinite(count)) {
    throw new Error("Invalid blog view count response");
  }
  return count;
}

export async function fetchBlogViewCounts(blogs) {
  return Promise.all(blogs.map(async (blog) => {
    const id = blog?.id ?? blog?.blog_id;
    if (id === null || id === undefined || id === "") return blog;
    try {
      return { ...blog, view_count: await getBlogViewCount(id) };
    } catch (error) {
      console.error(`Failed to load Review Microservice view count for blog ${id}:`, error);
      return blog;
    }
  }));
}

function buildUrl(path, appKeyOrId) {
  return `${getCmsBaseUrl(appKeyOrId)}${path}`;
}

function getErrorMessage(error, fallbackMessage) {
  return error?.response?.data?.message || error?.message || fallbackMessage;
}

function assertSuccessfulResponse(response, fallbackMessage) {
  const payload = response?.data;

  if (payload?.success === false) {
    throw new Error(payload?.message || fallbackMessage);
  }

  return payload;
}

function unwrapSingle(payload) {
  const data = payload?.data ?? null;

  if (data?.data && !Array.isArray(data.data)) {
    return data.data;
  }

  if (Array.isArray(data)) {
    return data[0] || null;
  }

  return data;
}

export async function fetchBlogs({ status = "all", page = 1, limit = 100, appId } = {}) {
  try {
    const normalizedStatus = String(status || "all").toLowerCase();
    const resolvedAppId = Number(appId || getCurrentBlogAppId());

    const path =
      normalizedStatus === "all"
        ? `/getBlog/${resolvedAppId}`
        : `/getBlogByStatus/${resolvedAppId}/${encodeURIComponent(normalizedStatus)}`;

    const response = await apiClient.get(buildUrl(path, resolvedAppId), {
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      params: { page, limit, _ts: Date.now() },
    });

    const payload = response?.data || {};
    const rawData =
      (Array.isArray(payload?.data) ? payload.data : null) ||
      (Array.isArray(payload?.data?.data) ? payload.data.data : null) ||
      (Array.isArray(payload?.blogs) ? payload.blogs : null) ||
      (Array.isArray(payload?.result) ? payload.result : null) ||
      (Array.isArray(payload) ? payload : []);

    return {
      success: Boolean(payload?.success ?? true),
      page: Number(payload?.page || page || 1),
      limit: Number(payload?.limit || limit || 100),
      total: Number(payload?.total || (Array.isArray(rawData) ? rawData.length : 0)),
      totalPages: Number(payload?.totalPages || 1),
      data: rawData,
    };
  } catch (error) {
    console.error("Failed to fetch blogs from CMS API:", error);
    return {
      success: false,
      page: Number(page || 1),
      limit: Number(limit || 100),
      total: 0,
      totalPages: 1,
      data: [],
      error: error?.message || "Failed to fetch blogs",
    };
  }
}

export async function fetchPosts() {
  const response = await fetchBlogs();
  return response.data;
}

export async function getBlogById(id) {
  try {
    const response = await apiClient.get(buildUrl(`/getBlogById/${id}`), {
      headers: {
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
      params: { _ts: Date.now() },
    });
    return unwrapSingle(response?.data);
  } catch (error) {
    if (error?.response?.status === 404) {
      return null;
    }

    throw new Error(getErrorMessage(error, "Failed to fetch blog"));
  }
}

export async function createBlog(payload) {
  try {
    const response = await apiClient.post(buildUrl("/postBlog"), payload);
    return assertSuccessfulResponse(response, "Failed to create blog");
  } catch (error) {
    throw new Error(getErrorMessage(error, "Failed to create blog"));
  }
}

export async function updateBlog(id, payload) {
  try {
    const response = await apiClient.put(buildUrl(`/putBlog/${id}`), payload);
    return assertSuccessfulResponse(response, "Failed to update blog");
  } catch (error) {
    throw new Error(getErrorMessage(error, "Failed to update blog"));
  }
}

export async function deleteBlog(id, appKeyOrId) {
  try {
    const response = await apiClient.delete(buildUrl(`/deleteBlog/${id}`, appKeyOrId));
    return response?.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "Failed to delete blog"));
  }
}
