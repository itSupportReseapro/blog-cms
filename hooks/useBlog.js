"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchBlogs, fetchBlogViewCounts } from "@/services/blog.service";

function applyBlogResponse(data, requestId, latestRequestRef, setPosts, setMeta, isActive = () => true) {
  const rows = Array.isArray(data?.data) ? data.data : [];
  setPosts(rows);
  setMeta({
    page: Number(data?.page || 1),
    limit: Number(data?.limit || 100),
    total: Number(data?.total || 0),
    totalPages: Number(data?.totalPages || 1),
  });

  // Load view totals after the CMS rows are visible, so a slow review service
  // cannot hold the entire dashboard list behind it.
  void fetchBlogViewCounts(rows).then((countedRows) => {
    if (!isActive() || requestId !== latestRequestRef.current) return;
    const countsById = new Map(countedRows.map((row) => [String(row?.id ?? row?.blog_id), row?.view_count]));
    setPosts((currentRows) => currentRows.map((row) => {
      const id = String(row?.id ?? row?.blog_id);
      return countsById.has(id) ? { ...row, view_count: countsById.get(id) } : row;
    }));
  }).catch((error) => {
    console.error("Failed to refresh blog view counts:", error);
  });
}

export function useBlog({ status = "all", page = 1, limit = 100, appId } = {}) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const latestRequestRef = useRef(0);
  const [meta, setMeta] = useState({
    page: Number(page || 1),
    limit: Number(limit || 100),
    total: 0,
    totalPages: 1,
  });

  const loadPosts = useCallback(async () => {
    const requestId = ++latestRequestRef.current;
    const data = await fetchBlogs({ status, page, limit, appId });

    if (requestId !== latestRequestRef.current) return;
    applyBlogResponse(data, requestId, latestRequestRef, setPosts, setMeta);
  }, [status, page, limit, appId]);

  useEffect(() => {
    let mounted = true;
    const requestId = ++latestRequestRef.current;

    async function init() {
      try {
        const data = await fetchBlogs({ status, page, limit, appId });
        if (mounted && requestId === latestRequestRef.current) {
          applyBlogResponse(data, requestId, latestRequestRef, setPosts, setMeta, () => mounted);
        }
      } finally {
        if (mounted && requestId === latestRequestRef.current) {
          setLoading(false);
        }
      }
    }

    init();

    return () => {
      mounted = false;
      if (requestId === latestRequestRef.current) latestRequestRef.current += 1;
    };
  }, [status, page, limit, appId]);

  return { posts, loading, meta, refetch: loadPosts };
}
