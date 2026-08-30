const express = require('express');
const cors = require('cors');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/items', async (req, res) => {
  try {
    const items = await prisma.item.findMany();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.post('/api/items', async (req, res) => {
  const { name, category, totalQty } = req.body;
  try {
    const newItem = await prisma.item.create({
      data: {
        name,
        category,
        totalQty: Number(totalQty),
        availableQty: Number(totalQty),
      },
    });
    res.json(newItem);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/items/:id', async (req, res) => {
  const { id } = req.params;
  try {
    const activeLogs = await prisma.borrowLog.findFirst({
      where: { itemId: Number(id), status: 'BORROWED' }
    });
    
    if (activeLogs) {
      return res.status(400).json({ error: 'ไม่สามารถลบได้เนื่องจากมีรายการยืมที่ยังไม่คืน' });
    }

    await prisma.item.delete({
      where: { id: Number(id) }
    });
    res.json({ message: 'ลบอุปกรณ์สำเร็จ' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/borrow', async (req, res) => {
  const { itemId, borrowerName } = req.body;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const item = await tx.item.findUnique({ where: { id: Number(itemId) } });
      if (!item || item.availableQty <= 0) {
        throw new Error('Item not available');
      }

      const updatedItem = await tx.item.update({
        where: { id: Number(itemId) },
        data: { availableQty: item.availableQty - 1 },
      });

      const borrowLog = await tx.borrowLog.create({
        data: {
          itemId: Number(itemId),
          borrowerName,
          status: 'BORROWED',
        },
      });

      return { updatedItem, borrowLog };
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put('/api/return/:logId', async (req, res) => {
  const { logId } = req.params;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const log = await tx.borrowLog.findUnique({ where: { id: Number(logId) } });
      if (!log || log.status === 'RETURNED') {
        throw new Error('Invalid log or already returned');
      }

      const updatedLog = await tx.borrowLog.update({
        where: { id: Number(logId) },
        data: { status: 'RETURNED', returnDate: new Date() },
      });

      const item = await tx.item.findUnique({ where: { id: log.itemId } });
      const updatedItem = await tx.item.update({
        where: { id: log.itemId },
        data: { availableQty: item.availableQty + 1 },
      });

      return { updatedLog, updatedItem };
    });

    res.json(result);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/logs', async (req, res) => {
  try {
    const logs = await prisma.borrowLog.findMany({
      include: { item: true },
      orderBy: { id: 'desc' },
    });
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});