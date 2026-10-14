'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import PdpButton from '@/assets/buttons/button';
import { UniversalTable } from '@/components/universal-table';
import { getActivityLogs } from '@/services/user.service';
import { formatDisplayDateTime } from '@/components/create-blog/createBlog.utils';

import PlusIcon from '@/assets/Images/icon/plus-icon.svg';

import './page.css';

const activityLogColumns = [
  { field: 'serial', label: 'Sl.No.', sortable: false },
  { field: 'dateTime', label: 'Date & Time', sortable: true },
  { field: 'user', label: 'User', sortable: true },
  { field: 'email', label: 'Email', sortable: true },
  { field: 'action', label: 'Action', sortable: true },
  { field: 'section', label: 'Section', sortable: true },
];

export default function ActivityLogPage() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    async function loadActivityLogs() {
      setLoading(true);
      try {
        const result = await getActivityLogs();
        if (isMounted) {
          if (Array.isArray(result?.data)) {
            setLogs(result.data);
          } else {
            setLogs([]);
          }
        }
      } catch {
        if (isMounted) {
          setLogs([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadActivityLogs();

    return () => {
      isMounted = false;
    };
  }, []);

  const formattedRows = useMemo(() => {
    return (logs || []).map((item, index) => {
      const id = item.id || item._id || index + 1;
      const rawDate = item.created_at || item.createdAt || item.date_time || item.dateTime || item.timestamp;
      const formattedDate = rawDate ? formatDisplayDateTime(rawDate) : "-";

      const userName = item.user?.name || item.user_name || item.userName || item.name || item.actor?.name || "-";
      const userEmail = item.user?.email || item.user_email || item.userEmail || item.email || item.actor?.email || "-";
      const action = item.action || item.activity || item.event || "-";
      const section = item.section || item.target || item.resource || item.module || "-";

      return {
        id,
        serial: String(index + 1).padStart(2, '0'),
        dateTime: formattedDate,
        user: userName,
        email: userEmail,
        action,
        section,
      };
    });
  }, [logs]);

  const toolbarLeft = (
    <Link href="/blog/blogs/create" className="activity-createLink">
      <PdpButton
        variant="primary"
        size="md"
        radius="sm"
        icon={PlusIcon}
        iconPosition="left"
        className="activity-createBtn"
      >
        Create Blog
      </PdpButton>
    </Link>
  );

  return (
    <section className="activity-log-wrapper">
      <div className="activity-main-card">
        <div className="activity-table-wrapper">
          <UniversalTable
            variant="data"
            rows={formattedRows}
            columns={activityLogColumns}
            toolbarLeft={toolbarLeft}
            searchPlaceholder="Search activity logs"
            rowKey="id"
            defaultPageSize={10}
            pageSizeOptions={[10, 25, 50]}
            breakpoint={768}
            enableFilters={true}
            showFilterButton={true}
            showFooter={true}
            exportFileBaseName="activity-log"
            bodyHeight={520}
            loading={loading}
          />
        </div>
      </div>
    </section>
  );
}
