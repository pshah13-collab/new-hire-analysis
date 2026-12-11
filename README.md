# Simple Inventory Tool

A small command-line tool that keeps track of products for a small shop.
You can add products, list them, look one up, change it, delete it, and
quickly see which products are about to run out.

Everything is stored in one file called `products.json`, and the tool
uses only Python, so there is nothing to install.

## What it does

- Each product has an **id**, a **name**, a **price**, and a **quantity**.
- Ids are given automatically: the first product gets 1, the next gets 2, and so on.
- A deleted id is never used again, so an id always means the same product.
- Prices are saved with two decimal places. If you type `4.5`, it is saved as `4.50`.
- The `lowstock` command shows products that are almost out of stock,
  lowest quantity first, so you know what to reorder.
- Every successful command prints its result as JSON, so it is easy
  to read and reuse in other programs.

## How to run it

Open Terminal, go to the folder with `products.py`, and run commands
like this:

```
python3 products.py <command>
```

## Commands

Options start with two dashes, like `--name`.

**Add a product** (`--name`, `--price`, `--quantity` are all required)

```
python3 products.py add --name "Notebook" --price 4.50 --quantity 10
```

Output:

```
{"id": 1, "name": "Notebook", "price": "4.50", "quantity": 10}
```

The id starts at 1 when the file is empty. If the file already has
products, the id keeps counting up (2, 3, ...), because ids are never
reused. The price is always saved with two decimals, even if you type
`4.5`.

**Show all products**

```
python3 products.py list
```

Output (after adding Notebook, a Pen for 1.25 with 100 pieces,
and an Eraser for 1.00 with 3 pieces):

```
[{"id": 1, "name": "Notebook", "price": "4.50", "quantity": 10}, {"id": 2, "name": "Pen", "price": "1.25", "quantity": 100}, {"id": 3, "name": "Eraser", "price": "1.00", "quantity": 3}]
```

**Show products that are running low**

```
python3 products.py lowstock --threshold 5
```

Output (only the Eraser has 5 or fewer left, so only it is shown):

```
[{"id": 3, "name": "Eraser", "price": "1.00", "quantity": 3}]
```

I added this command because of my practicum, where I worked on a
supply chain risk project. The idea there was to catch supply problems
early, before they cause damage. This is the same early warning for a
small shop owner: see what is about to run out now, so they can
reorder before a product finishes.

If nothing is low, the output is just `[]`.

**Look up one product by id**

```
python3 products.py get 1
```

Output:

```
{"id": 1, "name": "Notebook", "price": "4.50", "quantity": 10}
```

**Change a product** (give only the options you want to change)

```
python3 products.py update 1 --price 3.99 --quantity 12
```

Output:

```
{"id": 1, "name": "Notebook", "price": "3.99", "quantity": 12}
```

**Delete a product** (`--yes` is required, so you can't delete by accident)

```
python3 products.py delete 3 --yes
```

Output:

```
{"deleted_id": 3}
```

Without `--yes` the command refuses and deletes nothing:

```
python3 products.py delete 3
```

Output:

```
Error: delete needs --yes to run, e.g. python3 products.py delete 2 --yes
```

## Using a different data file

Put `--file <name>` before any command to use another data file instead
of `products.json`:

```
python3 products.py --file demo.json list
```

Output (demo.json does not exist yet, so the store is empty):

```
[]
```

This is handy for trying things out without touching your real data.
Each file is its own separate store.

## The data file

- `products.json` is created automatically next to `products.py`
  when you add your first product.
- Commands that only show information (list, get, lowstock) never
  create or change the file.
- If a command fails (for example a bad price), the file stays
  exactly as it was.
- You can open the file in any text editor, but it is safer to change
  data with the commands.

## If something goes wrong

The tool prints a short `Error: ...` message, never a long Python
error dump. For example, asking for a product that does not exist:

```
python3 products.py get 99
```

Output:

```
Error: no product with id 99
```

The exit code tells you what kind of thing happened:

| Exit code | Meaning                                      |
|-----------|----------------------------------------------|
| 0         | The command worked                           |
| 1         | Product id not found, or a problem with the data file |
| 2         | The command or the values were wrong (like a negative price) |
