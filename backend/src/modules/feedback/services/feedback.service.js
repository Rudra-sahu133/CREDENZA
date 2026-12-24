function idText(value) {
  return value == null ? "" : String(value._id ?? value.id ?? value);
}

export function createFeedbackService({ feedbackModel, organizationModel }) {
  return {
    async submitFeedback({ userId, workspaceContext, input }) {
      const workspaceId = idText(workspaceContext?.workspace?._id ?? workspaceContext?.workspace?.id);
      const workspaceType = workspaceContext?.workspace?.type;
      const organizationId = workspaceType === "ORGANIZATION"
        ? idText(workspaceContext?.organization?._id ?? workspaceContext?.organization?.id ?? workspaceContext?.workspace?.organizationId) || null
        : null;

      const created = await feedbackModel.create({
        user: userId,
        workspace: workspaceId,
        workspaceType,
        organization: organizationId,
        rating: input.rating,
        category: input.category,
        comments: input.comments,
      });

      return {
        feedback: {
          id: idText(created),
          rating: created.rating,
          category: created.category,
          comments: created.comments ?? null,
          workspaceType: created.workspaceType,
          createdAt: created.createdAt ?? null,
        },
      };
    },

    async listFeedback({ page, limit, category, rating }) {
      const filter = {};
      if (category !== "ALL") filter.category = category;
      if (rating !== null) filter.rating = rating;

      const [rows, total] = await Promise.all([
        feedbackModel.find(filter).sort({ createdAt: -1, _id: 1 }).skip((page - 1) * limit).limit(limit),
        feedbackModel.countDocuments(filter),
      ]);

      const orgIds = [...new Set(rows.map((row) => idText(row.organization)).filter(Boolean))];
      const organizations = orgIds.length && organizationModel
        ? await organizationModel.find({ _id: { $in: orgIds } })
        : [];
      const orgNameMap = new Map(organizations.map((org) => [idText(org), org.name]));

      return {
        feedback: rows.map((row) => ({
          id: idText(row),
          rating: row.rating,
          category: row.category,
          comments: row.comments ?? null,
          workspaceType: row.workspaceType,
          workspaceLabel: row.workspaceType === "ORGANIZATION"
            ? orgNameMap.get(idText(row.organization)) ?? "Organization Workspace"
            : "Personal Workspace",
          createdAt: row.createdAt ?? null,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    },
  };
}
