return {
  cmd = { 'blood', 'lsp' },
  filetypes = { 'blood' },
  root_dir = function(bufnr, on_dir)
    local name = vim.api.nvim_buf_get_name(bufnr)
    local root = vim.fs.root(name, 'workspace.blood')
      or vim.fs.root(name, 'package.blood')
      or vim.fs.root(name, '.git')
    if root then
      on_dir(root)
    end
  end,
}
