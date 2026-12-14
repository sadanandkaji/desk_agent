const sendSuccess = (res, data = null, message = 'Operation successful', statusCode = 200) => {
  const body = {
    success: true,
    message,
    timestamp: new Date().toISOString(),
  };
  if (data !== null && data !== undefined) {
    body.data = data;
  }
  return res.status(statusCode).json(body);
};

const sendPaginated = (res, data, pagination, message = 'Data retrieved', statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    data,
    pagination,
    message,
    timestamp: new Date().toISOString(),
  });
};

const buildPagination = ({ page = 1, limit = 20, totalItems = 0 }) => {
  const currentPage = Math.max(1, Number(page) || 1);
  const itemsPerPage = Math.min(100, Math.max(1, Number(limit) || 20));
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  return {
    currentPage,
    totalPages,
    totalItems,
    total: totalItems,
    itemsPerPage,
    limit: itemsPerPage,
    offset: (currentPage - 1) * itemsPerPage,
    hasNextPage: currentPage < totalPages,
    hasPrevPage: currentPage > 1,
  };
};

module.exports = {
  sendSuccess,
  sendPaginated,
  buildPagination,
};
